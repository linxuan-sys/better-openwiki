#!/usr/bin/env node
import { render } from "ink";
import {
  restoreScreenOnExit,
  ScrollShell,
  withFullScreen,
} from "./components/scroll-shell.js";
import { installCrashGuard } from "../agent/crash-guard.js";
import { loadOpenWikiEnv } from "../config/env.js";
import {
  commandLoadsEnvironment,
  parseCommand,
  shouldRunNonInteractively,
  type CliCommand,
} from "./commands.js";
import { shouldPrintStartupError } from "./run-mode.js";
import { resolveStartupCommand } from "./startup.js";
import { App } from "./app/app.js";
import {
  runAuthCommand,
  runCronCommand,
  runIngestCommand,
  runNgrokCommand,
  runPrintCommand,
  runVisualizeCommand,
} from "./runners.js";
import { runIntegrationsCommand, runMcpCommand } from "./integrations.js";
import { runLinkCommand, runWorkspaceCommand } from "./link.js";

/**
 * Commands handled by the native OpenWiki startup and rendering pipeline.
 */
type StandardCliCommand = Exclude<
  CliCommand,
  { kind: "integrations" } | { kind: "mcp" }
>;

// Register the last-resort handlers before any run starts, so a rejection that
// escapes every catch (e.g. a subagent error surfacing on the microtask queue) is
// stamped instead of hard-killing the process with no interrupted marker.
installCrashGuard();

const argv = process.argv.slice(2);
const parsedCommand = parseCommand(argv);

if (parsedCommand.kind === "integrations") {
  await runIntegrationsCommand(parsedCommand);
} else if (parsedCommand.kind === "mcp") {
  await runMcpCommand(parsedCommand);
} else {
  await runStandardCommand(parsedCommand);
}

/**
 * Runs commands that use the native OpenWiki model and application surfaces.
 *
 * @param parsedCommand - Parsed command outside the host-integration surface.
 */
async function runStandardCommand(
  parsedCommand: StandardCliCommand,
): Promise<void> {
  if (commandLoadsEnvironment(parsedCommand)) {
    await loadOpenWikiEnv();
  }

  const command = await resolveStartupCommand(parsedCommand, {
    cwd: process.cwd(),
    isStdinTTY: Boolean(process.stdin.isTTY),
  });

  if (command.kind === "link") {
    await runLinkCommand(command);
  } else if (command.kind === "workspace") {
    await runWorkspaceCommand(command);
  } else if (command.kind === "auth") {
    await runAuthCommand(command);
  } else if (command.kind === "ngrok") {
    await runNgrokCommand(command);
  } else if (command.kind === "cron") {
    await runCronCommand(command);
  } else if (command.kind === "ingest") {
    await runIngestCommand(command);
  } else if (command.kind === "visualize") {
    await runVisualizeCommand(command);
  } else if (shouldPrintStartupError(argv, parsedCommand, command)) {
    process.stderr.write(`${command.message}\n`);
    process.exitCode = command.exitCode;
  } else if (shouldRunNonInteractively(command, process.stdin.isTTY === true)) {
    await runPrintCommand(command);
  } else if (process.stdin.isTTY !== true) {
    // Piped or CI stdin: plain inline render, no alternate screen. Raw-mode
    // input hooks stay inactive because Ink's stdin is not a TTY.
    render(<App command={command} />, { exitOnCtrlC: false });
  } else {
    restoreScreenOnExit();
    const screen = withFullScreen(
      <ScrollShell>
        <App command={command} />
      </ScrollShell>,
      { exitOnCtrlC: false },
    );
    await screen.start();
  }
}
