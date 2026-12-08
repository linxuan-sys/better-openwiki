import React from "react";
import { Box, Text } from "ink";
import {
  getDefaultModelId,
  getProviderLabel,
  OPENWIKI_MODEL_ID_ENV_KEY,
  OPENWIKI_PROVIDER_ENV_KEY,
  OPENWIKI_REASONING_EFFORT_ENV_KEY,
  OPENWIKI_VERSION,
  resolveConfiguredProvider,
} from "../../config/constants.js";
import { sanitizeHeaderValue } from "../diagnostics/sanitize.js";
import { formatCwd } from "../format.js";

/** The OpenWiki block wordmark shown at the top of the full header. */
export const OPENWIKI_LOGO_LINES = [
  "   ██████╗ ██████╗ ███████╗███╗   ██╗    ██╗    ██╗██╗██╗  ██╗██╗",
  "  ██╔═══██╗██╔══██╗██╔════╝████╗  ██║    ██║    ██║██║██║ ██╔╝██║",
  "  ██║   ██║██████╔╝█████╗  ██╔██╗ ██║    ██║ █╗ ██║██║█████╔╝ ██║",
  "  ██║   ██║██╔═══╝ ██╔══╝  ██║╚██╗██║    ██║███╗██║██║██╔═██╗ ██║",
  "  ╚██████╔╝██║     ███████╗██║ ╚████║    ╚███╔███╔╝██║██║  ██╗██║",
  "   ╚═════╝ ╚═╝     ╚══════╝╚═╝  ╚═══╝     ╚══╝╚══╝ ╚═╝╚═╝  ╚═╝╚═╝",
];

/** Width of the widest logo line, used to gate whether the logo fits. */
export const OPENWIKI_LOGO_WIDTH = Math.max(
  ...OPENWIKI_LOGO_LINES.map((line) => line.length),
);

/**
 * Props for the session header.
 */
interface HeaderProps {
  /**
   * @default false Render the full bordered header with logo instead of the
   * single-line compact form.
   */
  compact?: boolean;

  /**
   * @default undefined Fall back to the model env override, then the configured
   * provider's default model id.
   */
  modelId?: string | null;

  /**
   * @default true Show the ASCII logo when it fits the terminal width.
   */
  showLogo?: boolean;

  subtitle: string;
}

/**
 * The session header showing OpenWiki version, provider, model, optional
 * reasoning effort, directory, and LangSmith tracing state. Renders a compact
 * single-line variant or the full bordered form with logo. All interpolated values pass through
 * sanitizeHeaderValue so control characters cannot reach the terminal.
 */
export function Header({
  compact = false,
  modelId,
  showLogo = true,
  subtitle,
}: HeaderProps) {
  const terminalColumns = process.stdout.columns ?? 80;
  const hasProviderConfig = Boolean(
    process.env[OPENWIKI_PROVIDER_ENV_KEY]?.trim(),
  );
  const hasModelConfig = Boolean(
    process.env[OPENWIKI_MODEL_ID_ENV_KEY]?.trim(),
  );
  const displayModelId =
    hasProviderConfig || hasModelConfig
      ? sanitizeHeaderValue(
          modelId ??
            process.env[OPENWIKI_MODEL_ID_ENV_KEY] ??
            getDefaultModelId(resolveConfiguredProvider()),
          Math.max(8, terminalColumns - 12),
        )
      : "No";
  const configuredReasoningEffort =
    process.env[OPENWIKI_REASONING_EFFORT_ENV_KEY]?.trim();
  const displayReasoningEffort = configuredReasoningEffort
    ? sanitizeHeaderValue(
        configuredReasoningEffort,
        Math.max(8, terminalColumns - 20),
      )
    : null;
  const configuredProvider = resolveConfiguredProvider();
  const displayProvider = hasProviderConfig
    ? getProviderLabel(configuredProvider)
    : "No";
  const displayDirectory = sanitizeHeaderValue(
    formatCwd(process.cwd()),
    Math.max(8, terminalColumns - 17),
  );
  const shouldShowLogo = showLogo && terminalColumns > OPENWIKI_LOGO_WIDTH;
  const tracingEnabled =
    process.env.LANGCHAIN_TRACING_V2 === "true" &&
    Boolean(process.env.LANGSMITH_API_KEY);

  if (compact) {
    return (
      <Box flexDirection="column" marginBottom={1}>
        <Text wrap="truncate">
          <Text color="cyan">{">_ "}</Text>
          <Text bold>OpenWiki</Text>{" "}
          <Text color="gray">v{OPENWIKI_VERSION}</Text>{" "}
          <Text color="gray">provider: </Text>
          <Text color="white">{displayProvider}</Text>{" "}
          <Text color="gray">model: </Text>
          <Text color="white">{displayModelId}</Text>
          {displayReasoningEffort ? (
            <>
              <Text color="gray"> effort: </Text>
              <Text color="white">{displayReasoningEffort}</Text>
            </>
          ) : null}
        </Text>
        <Text>
          <Text color={tracingEnabled ? "green" : "gray"}>
            {tracingEnabled ? "* " : "- "}
          </Text>
          <Text color={tracingEnabled ? "green" : "gray"}>
            LangSmith tracing {tracingEnabled ? "enabled" : "disabled"}
          </Text>
          <Text color="gray"> - </Text>
          <Text color="cyan">{subtitle}</Text>
        </Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" marginBottom={1}>
      {shouldShowLogo ? (
        <Box flexDirection="column" marginBottom={1}>
          {OPENWIKI_LOGO_LINES.map((line) => (
            <Text bold color="cyan" key={line} wrap="truncate">
              {line}
            </Text>
          ))}
        </Box>
      ) : null}
      <Box
        borderColor="cyan"
        borderStyle="round"
        flexDirection="column"
        marginBottom={1}
        paddingX={1}
      >
        <Text>
          <Text color="cyan">{">_ "}</Text>
          <Text bold>OpenWiki</Text>{" "}
          <Text color="gray">v{OPENWIKI_VERSION}</Text>{" "}
          <Text color="gray">agent docs for codebases</Text>
        </Text>
        <Text>
          <Text color="gray">provider: </Text>
          <Text color="white">{displayProvider}</Text>
        </Text>
        <Text>
          <Text color="gray">model: </Text>
          <Text color="white">{displayModelId}</Text>
        </Text>
        {displayReasoningEffort ? (
          <Text>
            <Text color="gray">reasoning effort: </Text>
            <Text color="white">{displayReasoningEffort}</Text>
          </Text>
        ) : null}
        <Text>
          <Text color="gray">directory: </Text>
          <Text color="white">{displayDirectory}</Text>
        </Text>
      </Box>
      <Text>
        <Text color={tracingEnabled ? "green" : "gray"}>
          {tracingEnabled ? "* " : "- "}
        </Text>
        <Text color={tracingEnabled ? "green" : "gray"}>
          LangSmith tracing {tracingEnabled ? "enabled" : "disabled"}
        </Text>
        <Text color="gray"> - </Text>
        <Text color="cyan">{subtitle}</Text>
      </Text>
      <Text color="gray">
        Tip: ask for a docs change, or use /exit when you are done.
      </Text>
    </Box>
  );
}
