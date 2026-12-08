import { createHash } from "node:crypto";
import { chmod, mkdir } from "node:fs/promises";
import path from "node:path";
import { scheduler } from "node:timers/promises";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import { ChatOpenAI } from "@langchain/openai";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { Event as ProtocolEvent } from "@langchain/protocol";
import {
  createDeepAgent,
  createFilesystemMiddleware,
  type DeepAgent,
} from "deepagents";
import { createOpenWikiConnectorTools } from "../connectors/tools.js";
import {
  DEBUG_ENV_KEYS,
  loadOpenWikiEnv,
  openWikiEnvDir,
} from "../config/env.js";
import { isFileNotFoundError } from "../platform/fs-errors.js";
import {
  isSecretLikeKey,
  PROVIDER_API_KEY_ENV_KEYS,
  sanitizeDiagnosticText,
} from "../platform/diagnostics.js";
import {
  openWikiHomeDisplayPath,
  openWikiLocalWikiDir,
} from "../config/openwiki-home.js";
import { requireResolvedLanguage } from "../platform/language.js";
import {
  resolveConceptTypeLabel,
  resolveIndexLabels,
} from "../okf/index-labels.js";
import { OpenWikiLocalShellBackend } from "./docs-only-backend.js";
import { getSelectedModelAvailability } from "../model-availability.js";
import { createOpenWikiIndexMiddleware } from "./okf-middleware.js";
import {
  createWikiTranslationMiddleware,
  resolveTranslationPlan,
} from "./translation-middleware.js";
import { createSystemPrompt, createUserPrompt } from "./prompt.js";
import { syncBundledSkills } from "./skills.js";
import {
  AGENT_FILESYSTEM_PERMISSIONS,
  CONVERSATION_HISTORY_MOUNT,
  createAgentBackend,
} from "./agent-backend.js";
import { runNativeRepositoryGeneration } from "./repository-runner.js";
import type {
  OpenWikiCommand,
  OpenWikiOutputMode,
  OpenWikiRunEvent,
  OpenWikiRunOptions,
  OpenWikiRunResult,
  RunContext,
} from "./types.js";
import {
  getDefaultModelId,
  getMissingProviderEnvKey,
  getProviderApiKeyEnvKey,
  getProviderBaseUrlEnvKey,
  getProviderBaseUrlWarnings,
  getProviderConfig,
  getProviderCredentialHint,
  getProviderLabel,
  getProviderModelOptions,
  getProvidersForKnownModelId,
  isModelIdForOtherProvider,
  isValidModelId,
  normalizeModelId,
  OPENAI_COMPATIBLE_STREAMING_ENV_KEY,
  OPENWIKI_MAX_OUTPUT_TOKENS_ENV_KEY,
  OPENWIKI_MODEL_ID_ENV_KEY,
  OPENWIKI_OPENROUTER_MAX_TOKENS_ENV_KEY,
  OPENWIKI_PROVIDER_ENV_KEY,
  OPENWIKI_PROVIDER_RETRY_ATTEMPTS_ENV_KEY,
  providerRequiresApiKey,
  providerRequiresBaseUrl,
  providerUsesResponsesApi,
  providerUsesStreaming,
  resolveConfiguredMaxOutputTokens,
  resolveConfiguredProvider,
  resolveOpenAiCompatibleStreamMessages,
  resolveOpenRouterProviderOnly,
  resolvePageConcurrency,
  resolveProviderBaseUrl,
  resolveProviderRetryAttempts,
  type OpenWikiProvider,
} from "../config/constants.js";
import { resolveReasoningConfig } from "../config/reasoning.js";
import {
  createOpenWikiContentSnapshot,
  createRunContext,
  persistRunMetadataIfChanged,
} from "./utils.js";
import { clearActiveRun, registerActiveRun } from "./crash-guard.js";
import { inStage, inStageSync, tagErrorStage } from "../telemetry/index.js";
import type { RunTelemetryContext } from "../telemetry/index.js";
import { OpenWikiIgnore } from "./openwiki-ignore.js";

export {
  AGENT_FILESYSTEM_PERMISSIONS,
  CONVERSATION_HISTORY_MOUNT,
  createAgentBackend,
};

export async function runOpenWikiAgent(
  command: OpenWikiCommand,
  cwd = openWikiLocalWikiDir,
  options: OpenWikiRunOptions = {},
  telemetryContext: RunTelemetryContext = {},
): Promise<OpenWikiRunResult> {
  const outputMode = options.outputMode ?? "local-wiki";
  const runtimeCwd = options.outputMode ? cwd : openWikiLocalWikiDir;
  const runTimestamp = new Date().toISOString();

  emitDebug(options, `command=${command}`);
  emitDebug(options, `cwd=${runtimeCwd}`);
  emitDebug(
    options,
    `userMessage=${options.userMessage ? "provided" : "not-provided"}`,
  );
  emitDebug(options, `userMessage.followup=${options.isFollowup === true}`);
  emitDebug(options, `env.beforeLoad ${formatEnvironmentDebug()}`);

  await loadOpenWikiEnv();
  await syncBundledSkills();
  emitDebug(options, `env=loaded ${openWikiHomeDisplayPath}/.env`);
  emitDebug(options, `env.afterLoad ${formatEnvironmentDebug()}`);

  const isRepositoryGeneration =
    outputMode === "repository" && (command === "init" || command === "update");

  if (isRepositoryGeneration) {
    const config = await resolveRunConfig(options, (resolved) => {
      telemetryContext.provider = resolved;
    });
    const model = inStageSync(
      "build",
      () =>
        createModel(
          config.provider,
          config.modelId,
          config.providerRetryAttempts,
          config.maxOutputTokens,
        ),
      { errorClass: "build_error", errorDetail: "model" },
    );
    const generation = await inStage(
      "run",
      () =>
        runNativeRepositoryGeneration({
          root: runtimeCwd,
          mode: command,
          language: options.language,
          force: Boolean(options.userMessage?.trim()),
          planningContext: options.userMessage,
          modelId: config.modelId,
          model,
          pageConcurrency: config.pageConcurrency,
          onEvent: options.onEvent,
        }),
      { errorClass: "agent_error" },
    );

    if (generation.skipped) {
      telemetryContext.outcome = "noop";
    }

    return {
      command,
      model: config.modelId,
      ...(generation.skipped ? { skipped: true } : {}),
    };
  }

  const openWikiIgnore =
    outputMode === "repository"
      ? await OpenWikiIgnore.load(runtimeCwd)
      : new OpenWikiIgnore([]);
  emitDebug(
    options,
    `openwikiignore.patterns=${openWikiIgnore.patterns.length}`,
  );

  // Published onto the shared context the instant the provider is resolved, so a
  // failure later in the run still attributes the provider. It stays undefined
  // only if the very first resolution step throws. The single telemetry boundary
  // (withRunTelemetry) reads this context to record the run.
  const config = await resolveRunConfig(options, (resolved) => {
    telemetryContext.provider = resolved;
  });

  return await runOpenWikiAgentCore(
    command,
    runtimeCwd,
    options,
    config.provider,
    config.modelId,
    config.providerRetryAttempts,
    config.maxOutputTokens,
    openWikiIgnore,
    runTimestamp,
  );
}

/**
 * Resolves everything the run needs before the agent is built: provider,
 * credentials, model id, and retry count. Any throw here is tagged `config` so
 * the failure telemetry locates it to the resolution stage. `onProviderResolved`
 * fires the moment the provider is known, letting the caller attribute a failure
 * that happens later in resolution to the right provider.
 */
async function resolveRunConfig(
  options: OpenWikiRunOptions,
  onProviderResolved: (provider: OpenWikiProvider) => void,
): Promise<{
  provider: OpenWikiProvider;
  modelId: string;
  providerRetryAttempts: number;
  pageConcurrency: number;
  maxOutputTokens: number | undefined;
}> {
  try {
    const provider = resolveConfiguredProvider();
    onProviderResolved(provider);

    const providerBaseUrl = resolveProviderBaseUrl(provider);
    emitDebug(options, `provider=${provider}`);
    if (providerBaseUrl) {
      emitDebug(
        options,
        `provider.baseUrl=${formatUrlDebugValue(providerBaseUrl)}`,
      );
    }
    ensureProviderCredentials(provider);
    emitDebug(options, `credentials=${provider} present`);
    ensureProviderBaseUrl(provider);

    const modelId = resolveModelId(options, provider);
    emitDebug(options, `model=${modelId}`);
    const modelAvailability = await getSelectedModelAvailability({
      provider,
      modelId,
      apiKey: getProviderApiKey(provider),
      baseUrl: providerBaseUrl,
    });
    if (modelAvailability.status === "unavailable") {
      throw new Error(
        `${getProviderLabel(provider)} does not make model "${modelId}" available to the configured credentials. Set ${OPENWIKI_MODEL_ID_ENV_KEY} to an available model.`,
      );
    }
    if (modelAvailability.status === "unknown") {
      emitDebug(
        options,
        `model.availability=unknown${
          modelAvailability.reason ? ` reason=${modelAvailability.reason}` : ""
        }`,
      );
    }
    const pageConcurrency = resolvePageConcurrency();
    emitDebug(options, `generation.pageConcurrency=${pageConcurrency}`);
    const providerRetryAttempts = resolveProviderRetryAttempts(process.env, {
      pageConcurrency,
    });
    emitDebug(options, `provider.retryAttempts=${providerRetryAttempts}`);
    const maxOutputTokens = resolveConfiguredMaxOutputTokens(provider);
    emitDebug(
      options,
      `model.maxOutputTokens=${maxOutputTokens ?? "provider-default"}`,
    );
    return {
      provider,
      modelId,
      providerRetryAttempts,
      pageConcurrency,
      maxOutputTokens,
    };
  } catch (error) {
    tagErrorStage(error, "config");
    throw error;
  }
}

export type OpenWikiAgentOptions = {
  command: OpenWikiCommand;
  cwd: string;
  language?: string | null;
  model: BaseChatModel;
  onEvent?: (event: OpenWikiRunEvent) => void;
  outputMode: OpenWikiOutputMode;
};

/**
 * Creates an OpenWiki DeepAgent graph from an already-initialized chat model.
 *
 * This low-level factory prepares runtime state but does not own persisted run
 * metadata or successful-run Claims finalization. Use {@link runOpenWikiAgent}
 * for the complete persisted run boundary.
 *
 * @param options - Initialized model and graph options.
 * @returns Configured OpenWiki agent graph.
 */
export async function createOpenWikiAgent(
  options: OpenWikiAgentOptions,
): Promise<DeepAgent> {
  if (!path.isAbsolute(options.cwd)) {
    throw new Error("OpenWiki agent cwd must be an absolute path.");
  }

  if (options.outputMode === "repository" && options.command !== "chat") {
    throw new Error(
      "Repository init/update use the OpenWiki page-job runner; call runOpenWikiAgent instead of createOpenWikiAgent.",
    );
  }

  await syncBundledSkills();
  const openWikiIgnore =
    options.outputMode === "repository"
      ? await OpenWikiIgnore.load(options.cwd)
      : new OpenWikiIgnore([]);
  const context = await createRunContext(
    options.cwd,
    options.outputMode,
    options.language,
  );
  const checkpointer = await createCheckpointer(
    resolveCheckpointTarget(options.command),
  );

  return createOpenWikiAgentGraph({
    ...options,
    checkpointer,
    context,
    openWikiIgnore,
    runTimestamp: new Date().toISOString(),
  });
}

type OpenWikiAgentGraphOptions = OpenWikiAgentOptions & {
  /**
   * SQLite graph checkpointer.
   */
  checkpointer: SqliteSaver;

  /**
   * Persisted run context.
   */
  context: RunContext;

  /**
   * Active repository read boundary.
   */
  openWikiIgnore: OpenWikiIgnore;

  /**
   * Single provenance time shared by generated and verified events.
   */
  runTimestamp: string;
};

function createOpenWikiAgentGraph(
  options: OpenWikiAgentGraphOptions,
): DeepAgent {
  const wikiBackend = new OpenWikiLocalShellBackend({
    docsOnly: options.command !== "chat",
    openWikiIgnore: options.openWikiIgnore,
    maxOutputBytes: 100_000,
    outputMode: options.outputMode,
    rootDir: options.cwd,
    timeout: 120,
    virtualMode: true,
  });
  const backend = createAgentBackend(wikiBackend);
  // An update inherits the wiki's persisted language unless --language requests a
  // different one. The plan drives a beforeAgent pass that, on a switch,
  // retranslates every page so the incremental update does not leave a mix of the
  // old and new language, and on any update retries pages a prior run left
  // pending. It is undefined for init and chat, which never translate.
  const translation = resolveTranslationPlan(
    options.command,
    requireResolvedLanguage(options.language),
    options.context.lastUpdate?.language,
  );
  // Localized headings for the deterministic directory indexes, plus the
  // localized fallback `type` stamped on pages the code has to repair. Both fall
  // back to English for any language not in the static maps.
  const indexLabels = resolveIndexLabels(options.context.language);
  const conceptType = resolveConceptTypeLabel(options.context.language);
  // The caller supplies one stamp time for the whole run, shared by generated
  // provenance here and Claims verification at successful-run finalization.
  return createDeepAgent({
    model: options.model,
    tools: createOpenWikiConnectorTools(options.outputMode),
    checkpointer: options.checkpointer,
    backend,
    middleware: [
      // DeepAgents also applies this replacement to its general-purpose
      // subagent. Personal runs have no shell tool, regardless of command.
      ...(options.outputMode === "local-wiki"
        ? [
            createFilesystemMiddleware({
              backend,
              permissions: AGENT_FILESYSTEM_PERMISSIONS,
              tools: [
                "ls",
                "read_file",
                "glob",
                "grep",
                "write_file",
                "edit_file",
              ],
            }),
          ]
        : []),
      ...(options.command === "chat"
        ? []
        : [
            ...(translation
              ? [
                  createWikiTranslationMiddleware(
                    wikiBackend,
                    options.outputMode,
                    options.model,
                    translation,
                    (message) => {
                      options.onEvent?.({ type: "text", text: message });
                      // Also emit to stderr so the warning survives the TUI
                      // re-render and --print's discard of streamed text.
                      process.stderr.write(`${message}\n`);
                    },
                    // The pass announces itself with one line in place of the
                    // suppressed per-token translation output. It is routine
                    // progress, so unlike a warning it is not mirrored to stderr.
                    // The trailing blank line keeps it a distinct Markdown block:
                    // the TUI coalesces consecutive text events into one
                    // block-lexed log item, so without it the status would run
                    // straight into the agent's first streamed line.
                    (message) => {
                      options.onEvent?.({
                        type: "text",
                        text: `${message}\n\n`,
                      });
                    },
                  ),
                ]
              : []),
            createOpenWikiIndexMiddleware(
              wikiBackend,
              options.outputMode,
              indexLabels,
              conceptType,
              options.runTimestamp,
            ),
          ]),
    ],
    skills: ["/skills/"],
    subagents: [],
    permissions: AGENT_FILESYSTEM_PERMISSIONS,
    systemPrompt: createSystemPrompt(
      options.command,
      options.outputMode,
      options.context.language,
      options.openWikiIgnore,
    ),
  });
}

async function runOpenWikiAgentCore(
  command: OpenWikiCommand,
  cwd: string,
  options: OpenWikiRunOptions,
  provider: OpenWikiProvider,
  modelId: string,
  providerRetryAttempts: number,
  maxOutputTokens: number | undefined,
  openWikiIgnore: OpenWikiIgnore,
  runTimestamp: string,
): Promise<OpenWikiRunResult> {
  const outputMode = options.outputMode ?? "local-wiki";
  const context = await inStage(
    "build",
    () => createRunContext(cwd, outputMode, options.language),
    { errorClass: "build_error", errorDetail: "run_context" },
  );
  emitDebug(options, "context=created");
  const openWikiSnapshotBefore =
    command === "chat"
      ? null
      : await inStage(
          "build",
          () => createOpenWikiContentSnapshot(cwd, outputMode),
          { errorClass: "build_error", errorDetail: "snapshot" },
        );
  emitDebug(options, "openwiki.snapshot=created");
  const model = inStageSync(
    "build",
    () =>
      createModel(provider, modelId, providerRetryAttempts, maxOutputTokens),
    { errorClass: "build_error", errorDetail: "model" },
  );
  emitDebug(options, `model.provider=${provider}`);
  emitDebug(options, "model=initialized");
  const threadId = options.threadId ?? createThreadId(cwd, createRunThreadId());
  emitDebug(options, `thread=${threadId}`);
  const checkpointTarget = resolveCheckpointTarget(command);
  const checkpointer = await inStage(
    "build",
    () => createCheckpointer(checkpointTarget),
    { errorClass: "checkpointer_error", errorDetail: "create" },
  );
  emitDebug(
    options,
    checkpointTarget.persistent
      ? `checkpointer=${formatUrlDebugValue(checkpointTarget.connString)}`
      : "checkpointer=memory",
  );
  const agent = inStageSync(
    "build",
    () =>
      createOpenWikiAgentGraph({
        command,
        cwd,
        language: options.language,
        model,
        onEvent: options.onEvent,
        outputMode,
        checkpointer,
        context,
        openWikiIgnore,
        runTimestamp,
      }),
    { errorClass: "build_error", errorDetail: "agent" },
  );
  emitDebug(options, "agent=created");

  const input = {
    messages: [
      {
        role: "user",
        content: createRunUserMessage(command, cwd, context, options),
      },
    ],
  };

  // "messages" stream mode forces @langchain/core to route the model's
  // `.invoke()` through chunk aggregation. Providers that stream reasoning
  // deltas before the first `role: "assistant"` delta (z.ai GLM) aggregate to
  // a ChatMessageChunk, which the agent loop's wrapModelCall validator
  // rejects: `expected AIMessage or Command, got object` (issue #659). The
  // openai-compatible provider can point at any endpoint, so it gets the
  // safe "updates" mode by default; known-good endpoints can opt back in
  // with OPENWIKI_OPENAI_COMPATIBLE_STREAM_MESSAGES=true.
  const streamMessagesEnabled =
    provider !== "openai-compatible" || resolveOpenAiCompatibleStreamMessages();
  const streamModes = streamMessagesEnabled
    ? (["messages", "tools"] as const)
    : (["updates", "tools"] as const);
  const streamModesLabel = streamModes.join(",");
  emitDebug(options, `stream=opening modes=${streamModesLabel} subgraphs=true`);
  const stream = await inStage(
    "build",
    () =>
      agent.stream(input, {
        configurable: {
          thread_id: threadId,
        },
        streamMode: [...streamModes],
        subgraphs: true,
      }),
    { errorClass: "build_error", errorDetail: "stream_open" },
  );
  emitDebug(options, `stream=started modes=${streamModesLabel} subgraphs=true`);

  // Register with the crash guard for exactly the stream-consumption window so
  // escaped runtime failures become interrupted-stamped runs instead of silent
  // process aborts. The finally clears the registration after every run.
  registerActiveRun({
    command,
    cwd,
    modelId,
    outputMode,
    snapshotBefore: openWikiSnapshotBefore ?? undefined,
    language: context.language,
  });

  let unhandledChunkCount = 0;

  try {
    for await (const chunk of stream) {
      const event = parseAgentStreamChunk(chunk);

      if (event) {
        options.onEvent?.(event);
        // React batches updates from the async iterator; yield so Ink can paint
        // streamed text before the iterator completes.
        await scheduler.yield();
      } else if (options.debug && unhandledChunkCount < 3) {
        emitDebug(
          options,
          `stream.unhandledChunk ${describeStreamChunkShape(chunk)}`,
        );
        unhandledChunkCount += 1;
      }
    }
    emitDebug(options, "stream=completed");
  } catch (error) {
    tagErrorStage(error, "run");

    // Persist metadata even when the stream fails late, so content that was
    // already generated stays diffable by future updates. The run is recorded
    // as interrupted so the next update is not skipped as a no-op against a
    // possibly partial wiki. Persistence errors are swallowed here so the
    // original run error propagates.
    try {
      const metadataWritten = await persistRunMetadataIfChanged(
        command,
        cwd,
        modelId,
        outputMode,
        openWikiSnapshotBefore,
        "interrupted",
        context.language,
      );
      emitDebug(
        options,
        metadataWritten ? "metadata=written" : "metadata=skipped",
      );
    } catch {
      emitDebug(options, "metadata=writeFailed");
    }

    throw error;
  } finally {
    clearActiveRun();
    prunePersistentCheckpointHistory(
      checkpointTarget,
      checkpointer,
      threadId,
      options,
    );
  }

  if (checkpointTarget.persistent) {
    // Locking down the checkpoint file is a checkpointer concern; a filesystem
    // failure here owns to us, not the user, so it carries its own class rather
    // than the stage-only tag the metadata write below relies on.
    await inStage(
      "finalize",
      () => chmodIfExists(checkpointTarget.connString, 0o600),
      { errorClass: "checkpointer_error", errorDetail: "chmod" },
    );
  }

  // Stage-only tag: a write failure here classifies from the raw error (a
  // filesystem code becomes filesystem_error), and deriveOwner's finalize
  // exception routes that to openwiki since the run reached our own persistence.
  let metadataWritten: boolean;

  try {
    metadataWritten = await inStage("finalize", async () => {
      return persistRunMetadataIfChanged(
        command,
        cwd,
        modelId,
        outputMode,
        openWikiSnapshotBefore,
        "complete",
        context.language,
      );
    });
  } catch (error) {
    try {
      await persistRunMetadataIfChanged(
        command,
        cwd,
        modelId,
        outputMode,
        openWikiSnapshotBefore,
        "interrupted",
        context.language,
      );
    } catch {
      emitDebug(options, "metadata=writeFailed");
    }
    throw error;
  }

  if (metadataWritten) {
    emitDebug(options, "metadata=written");
  } else {
    emitDebug(
      options,
      command === "chat"
        ? "metadata=skipped command=chat"
        : "metadata=skipped openwiki=unchanged",
    );
  }

  return {
    command,
    model: modelId,
  };
}

/**
 * Builds the initial user message for a production run.
 *
 * @param command - Current OpenWiki command.
 * @param cwd - Absolute runtime root.
 * @param context - Persisted run context.
 * @param options - User-supplied run options.
 * @returns Follow-up text or a fully populated command prompt.
 */
function createRunUserMessage(
  command: OpenWikiCommand,
  cwd: string,
  context: Awaited<ReturnType<typeof createRunContext>>,
  options: OpenWikiRunOptions,
): string {
  if (options.isFollowup === true && options.userMessage?.trim()) {
    return options.userMessage.trim();
  }

  return createUserPrompt(
    command,
    context,
    options.userMessage ?? null,
    options.outputMode ?? "local-wiki",
    cwd,
  );
}

const checkpointPath = path.join(openWikiEnvDir, "openwiki.sqlite");

export type CheckpointTarget = {
  connString: string;
  persistent: boolean;
};

async function createCheckpointer(
  target: CheckpointTarget,
): Promise<SqliteSaver> {
  if (target.persistent) {
    await prepareCheckpointDirectory(target.connString);
  }

  return SqliteSaver.fromConnString(target.connString);
}

async function prepareCheckpointDirectory(filePath: string): Promise<void> {
  const checkpointDir = path.dirname(filePath);
  await mkdir(checkpointDir, {
    recursive: true,
    mode: 0o700,
  });
  await chmodIfExists(checkpointDir, 0o700);
}

// SqliteSaver.put() only ever inserts new checkpoint rows; nothing in the
// checkpointer itself prunes older ones. A chat session reuses the same
// thread_id for every turn, so the sqlite file grows by a full state
// snapshot on every graph step for as long as the session runs. OpenWiki
// never resumes a chat turn from anything but the latest checkpoint, so
// history beyond that is pure waste and safe to discard here.
export function pruneCheckpointHistory(
  checkpointer: SqliteSaver,
  threadId: string,
): void {
  const prune = checkpointer.db.transaction((id: string) => {
    checkpointer.db
      .prepare(
        `DELETE FROM checkpoints
         WHERE thread_id = ?
           AND (checkpoint_ns, checkpoint_id) NOT IN (
             SELECT checkpoint_ns, checkpoint_id FROM (
               SELECT checkpoint_ns, checkpoint_id,
                      ROW_NUMBER() OVER (
                        PARTITION BY checkpoint_ns ORDER BY checkpoint_id DESC
                      ) AS rank
               FROM checkpoints
               WHERE thread_id = ?
             )
             WHERE rank = 1
           )`,
      )
      .run(id, id);

    checkpointer.db
      .prepare(
        `DELETE FROM writes
         WHERE thread_id = ?
           AND (checkpoint_ns, checkpoint_id) NOT IN (
             SELECT checkpoint_ns, checkpoint_id FROM checkpoints WHERE thread_id = ?
             UNION
             SELECT checkpoint_ns, parent_checkpoint_id FROM checkpoints
             WHERE thread_id = ? AND parent_checkpoint_id IS NOT NULL
           )`,
      )
      .run(id, id, id);
  });

  prune(threadId);
}

function prunePersistentCheckpointHistory(
  checkpointTarget: CheckpointTarget,
  checkpointer: SqliteSaver,
  threadId: string,
  options: OpenWikiRunOptions,
): void {
  if (!checkpointTarget.persistent) {
    return;
  }

  try {
    pruneCheckpointHistory(checkpointer, threadId);
    emitDebug(options, "checkpoint.pruned");
  } catch {
    emitDebug(options, "checkpoint.pruneFailed");
  }
}

export function resolveCheckpointTarget(
  command: OpenWikiCommand,
): CheckpointTarget {
  if (command === "chat") {
    return {
      connString: checkpointPath,
      persistent: true,
    };
  }

  return {
    connString: ":memory:",
    persistent: false,
  };
}

async function chmodIfExists(filePath: string, mode: number): Promise<void> {
  try {
    await chmod(filePath, mode);
  } catch (error) {
    if (!isFileNotFoundError(error)) {
      throw error;
    }
  }
}

export function createOpenWikiThreadId(cwd = process.cwd()): string {
  return createThreadId(cwd, createRunThreadId());
}

function createThreadId(cwd: string, runId: string): string {
  const digest = createHash("sha256").update(path.resolve(cwd)).digest("hex");

  return `openwiki-${digest.slice(0, 32)}-${runId}`;
}

function createRunThreadId(): string {
  return `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function emitDebug(options: OpenWikiRunOptions, message: string): void {
  if (!options.debug) {
    return;
  }

  options.onEvent?.({
    type: "debug",
    message,
  });
}

function ensureProviderCredentials(provider: OpenWikiProvider): void {
  const missingEnvKey = getMissingProviderEnvKey(provider);

  if (!missingEnvKey) {
    return;
  }

  const hint = getProviderCredentialHint(provider);

  throw new Error(
    `${missingEnvKey} is required to run OpenWiki with ${getProviderLabel(provider)}.${
      hint ? ` ${hint}` : ""
    }`,
  );
}

function ensureProviderBaseUrl(provider: OpenWikiProvider): void {
  const baseUrlEnvKey = getProviderBaseUrlEnvKey(provider) ?? "base URL";
  const baseUrl = resolveProviderBaseUrl(provider);

  if (!baseUrl) {
    if (providerRequiresBaseUrl(provider)) {
      throw new Error(
        `${baseUrlEnvKey} is required to run OpenWiki with ${getProviderLabel(provider)}.`,
      );
    }

    return;
  }

  const warnings = getProviderBaseUrlWarnings(provider, baseUrl);
  if (warnings.length > 0) {
    throw new Error(`${baseUrlEnvKey} is invalid: ${warnings.join(", ")}.`);
  }
}

export function resolveModelId(
  options: OpenWikiRunOptions,
  provider: OpenWikiProvider,
): string {
  const configuredModelId =
    options.modelId ?? process.env[OPENWIKI_MODEL_ID_ENV_KEY];

  if (!configuredModelId && getProviderModelOptions(provider).length === 0) {
    throw new Error(
      `${OPENWIKI_MODEL_ID_ENV_KEY} is required to run OpenWiki with ${getProviderLabel(provider)}.`,
    );
  }

  const modelId = normalizeModelId(
    configuredModelId ?? getDefaultModelId(provider),
  );

  if (!isValidModelId(modelId)) {
    throw new Error(
      `Invalid model ID configured in ${OPENWIKI_MODEL_ID_ENV_KEY}.`,
    );
  }

  warnOnProviderModelMismatch(options, provider, modelId);

  return modelId;
}

// Non-fatal: if the configured model is a known model of a different provider
// (e.g. an Anthropic model left in OPENWIKI_MODEL_ID while the provider is now
// OpenAI), surface an actionable warning instead of letting the request fail
// later with an opaque provider-side 400/404. The run still proceeds, since a
// custom endpoint or gateway may legitimately serve the model.
function warnOnProviderModelMismatch(
  options: OpenWikiRunOptions,
  provider: OpenWikiProvider,
  modelId: string,
): void {
  if (!isModelIdForOtherProvider(modelId, provider)) {
    return;
  }

  const otherProviders = getProvidersForKnownModelId(modelId, provider)
    .map((otherProvider) => getProviderLabel(otherProvider))
    .join(", ");
  const message =
    `Warning: model "${modelId}" is not a known ${getProviderLabel(provider)} model ` +
    `(it belongs to ${otherProviders}). The request may fail. ` +
    `Set ${OPENWIKI_MODEL_ID_ENV_KEY} to a ${getProviderLabel(provider)} model, or switch providers.`;

  emitDebug(options, `model.mismatch provider=${provider} model=${modelId}`);
  options.onEvent?.({ type: "text", text: message });
  // Also emit to stderr so the warning survives on failure, where the TUI
  // re-renders the log away and --print discards buffered streamed text.
  process.stderr.write(`${message}\n`);
}

// OpenRouter attribution headers, sent so OpenWiki's traffic is identifiable in
// OpenRouter's provider dashboards.
const OPENWIKI_SITE_URL = "https://github.com/langchain-ai/openwiki";
const OPENWIKI_SITE_NAME = "OpenWiki";

export function createModel(
  provider: OpenWikiProvider,
  modelId: string,
  providerRetryAttempts: number,
  maxOutputTokens?: number,
  streamIdleTimeout?: number,
) {
  // Kept for call-site compatibility: the OpenAI transport exposes no separate
  // stream idle-timeout knob.
  void streamIdleTimeout;

  if (provider === "mistral") {
    if (!getProviderApiKey(provider)?.trim()) {
      throw new Error("MISTRAL_API_KEY is required for the Mistral provider.");
    }
    if (process.env.OPENAI_CUSTOM_HEADERS?.trim()) {
      throw new Error(
        "Remove OPENAI_CUSTOM_HEADERS when using the Mistral provider.",
      );
    }
  }

  const providerConfig = getProviderConfig(provider);
  // Everything except first-party OpenAI is reached through an
  // OpenAI-compatible gateway, which needs the request normalizer, non-strict
  // tool calling and the gateway-safe streaming defaults.
  const compatibleGateway =
    provider === "openai-compatible" ||
    providerConfig.compatibleGateway === true;
  const useResponsesApi = providerUsesResponsesApi(provider, modelId);
  const configuredMaxOutputTokens =
    maxOutputTokens ?? resolveConfiguredMaxOutputTokens(provider);
  const reasoningConfig = resolveReasoningConfig(
    provider,
    modelId,
    process.env,
    { useResponsesApi },
  );

  // GPT-5.6 supports `max` before some OpenAI SDK type unions include it. The
  // documented Responses payload is still `reasoning: { effort }`, so keep the
  // compatibility cast narrowly at the ChatOpenAI constructor boundary.
  const responsesReasoningOptions =
    reasoningConfig?.transport === "responses-reasoning"
      ? { reasoning: { effort: reasoningConfig.effort as never } }
      : {};
  const providerOnly =
    provider === "openrouter" ? resolveOpenRouterProviderOnly() : undefined;
  const modelKwargs = {
    ...(reasoningConfig?.transport === "chat-completions-reasoning-effort"
      ? { reasoning_effort: reasoningConfig.effort }
      : {}),
    ...(providerOnly ? { provider: { only: providerOnly } } : {}),
  };
  const defaultHeaders = {
    ...providerConfig.defaultHeaders,
    ...(provider === "openrouter"
      ? {
          "HTTP-Referer": OPENWIKI_SITE_URL,
          "X-Title": OPENWIKI_SITE_NAME,
        }
      : {}),
  };
  const baseURL = resolveProviderBaseUrl(provider);

  return new ChatOpenAI({
    // A keyless local gateway still needs a non-empty key to satisfy the
    // constructor's check; the endpoint ignores it.
    apiKey: providerRequiresApiKey(provider)
      ? getProviderApiKey(provider)
      : (getProviderApiKey(provider) ?? "local"),
    model: modelId,
    useResponsesApi,
    // OpenAI-compatible gateways may treat omitted strict mode differently.
    // These tools use optional fields, so preserve their non-strict semantics.
    supportsStrictToolCalling: !compatibleGateway,
    ...(configuredMaxOutputTokens === undefined
      ? {}
      : { maxTokens: configuredMaxOutputTokens }),
    ...responsesReasoningOptions,
    ...(Object.keys(modelKwargs).length > 0 ? { modelKwargs } : {}),
    ...(compatibleGateway
      ? {
          streamUsage: false,
          // Some gateways only serve the streaming transport; see
          // resolveOpenAiCompatibleStreaming for the full rationale. Spread
          // rather than assigning a boolean: `streaming: false` is not the same
          // as omitting the key, because LangChain turns it into
          // `disableStreaming`.
          ...(providerUsesStreaming(provider) ? { streaming: true } : {}),
        }
      : {}),
    maxRetries: providerRetryAttempts,
    configuration: {
      ...(baseURL ? { baseURL } : {}),
      ...(Object.keys(defaultHeaders).length > 0 ? { defaultHeaders } : {}),
      // The normalizer only rewrites /chat/completions bodies, so the Responses
      // transport does not need it.
      ...(compatibleGateway && !useResponsesApi
        ? { fetch: createOpenAiCompatibleFetch() }
        : {}),
    },
  });
}

function createOpenAiCompatibleFetch(): typeof fetch {
  return (input, init) =>
    globalThis.fetch(
      input,
      normalizeOpenAiCompatibleChatCompletionsInit(input, init) ?? init,
    );
}

function getFetchInputUrl(input: Parameters<typeof fetch>[0]): string | null {
  if (typeof input === "string") {
    return input;
  }

  if (input instanceof URL) {
    return input.toString();
  }

  return "url" in input && typeof input.url === "string" ? input.url : null;
}

function parseJsonRecord(value: string | null): Record<string, unknown> | null {
  if (value === null) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as unknown;

    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeOpenAiCompatibleChatCompletionsInit(
  input: Parameters<typeof fetch>[0],
  init: Parameters<typeof fetch>[1],
): Parameters<typeof fetch>[1] | null {
  if (!isOpenAiCompatibleChatCompletionsRequest(input, init)) {
    return null;
  }

  const body = typeof init?.body === "string" ? init.body : null;
  const parsedBody = parseJsonRecord(body);
  const normalizedBody =
    parsedBody === null
      ? null
      : normalizeOpenAiCompatibleChatCompletionsBody(parsedBody);

  return normalizedBody === null
    ? null
    : {
        ...init,
        body: JSON.stringify(normalizedBody),
      };
}

function isOpenAiCompatibleChatCompletionsRequest(
  input: Parameters<typeof fetch>[0],
  init: Parameters<typeof fetch>[1],
): boolean {
  const method = init?.method;

  if (method !== undefined && method.toUpperCase() !== "POST") {
    return false;
  }

  const url = getFetchInputUrl(input);

  if (url === null) {
    return false;
  }

  try {
    return new URL(url).pathname.endsWith("/chat/completions");
  } catch {
    return url.includes("/chat/completions");
  }
}

function normalizeOpenAiCompatibleChatCompletionsBody(
  body: Record<string, unknown>,
): Record<string, unknown> | null {
  const messages = body.messages;

  if (!Array.isArray(messages)) {
    return null;
  }

  let changed = false;
  const normalizedMessages = (messages as unknown[]).map((message) => {
    if (!isRecord(message)) {
      return message;
    }

    const content = normalizeOpenAiCompatibleTextContent(message.content);

    if (content === null) {
      return message;
    }

    changed = true;
    return { ...message, content };
  });

  return changed ? { ...body, messages: normalizedMessages } : null;
}

function normalizeOpenAiCompatibleTextContent(
  content: unknown,
): Record<string, unknown>[] | null {
  if (!Array.isArray(content) || content.length !== 1) {
    return null;
  }

  const [nestedContent] = content as unknown[];

  if (!Array.isArray(nestedContent) || nestedContent.length === 0) {
    return null;
  }

  return nestedContent.every(isOpenAiCompatibleTextContentBlock)
    ? nestedContent
    : null;
}

function isOpenAiCompatibleTextContentBlock(
  block: unknown,
): block is Record<string, unknown> {
  return (
    isRecord(block) && block.type === "text" && typeof block.text === "string"
  );
}

function getProviderApiKey(provider: OpenWikiProvider): string | undefined {
  const apiKeyEnvKey = getProviderApiKeyEnvKey(provider);

  return apiKeyEnvKey ? process.env[apiKeyEnvKey] : undefined;
}

export function parseAgentStreamChunk(chunk: unknown): OpenWikiRunEvent | null {
  if (!isAgentStreamChunk(chunk)) {
    return null;
  }

  const [namespace, mode, payload] = chunk;

  if (mode === "tools") {
    return parseToolStreamEvent(payload);
  }

  if (mode === "updates") {
    return parseUpdatesChunk(namespace, payload);
  }

  const text = extractMessageText(payload);

  return text.length > 0
    ? {
        source: getStreamSource(namespace),
        type: "text",
        text,
      }
    : null;
}

/**
 * Parses the Agent Protocol event shape exposed by the public agent factory.
 */
export function parseStreamEvent(chunk: unknown): OpenWikiRunEvent | null {
  if (!isProtocolStreamEvent(chunk)) {
    return null;
  }

  if (chunk.method === "messages") {
    const text = extractMessageText(chunk.params.data);

    return text.length > 0
      ? {
          source: getStreamSource(chunk.params.namespace),
          type: "text",
          text,
        }
      : null;
  }

  if (chunk.method === "tools") {
    return parseToolStreamEvent(chunk.params.data);
  }

  return null;
}

function isProtocolStreamEvent(value: unknown): value is ProtocolEvent {
  return (
    isRecord(value) &&
    value.type === "event" &&
    typeof value.method === "string" &&
    isRecord(value.params) &&
    "data" in value.params
  );
}

function isAgentStreamChunk(
  value: unknown,
): value is [string[], "messages" | "tools" | "updates", unknown] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    Array.isArray(value[0]) &&
    value[0].every((part) => typeof part === "string") &&
    (value[1] === "messages" || value[1] === "tools" || value[1] === "updates")
  );
}

/**
 * Extracts the last assistant text from an "updates" mode state-delta chunk.
 * LangGraph "updates" chunks carry the per-node state diff rather than raw
 * message tokens, so the payload is { nodeName: { messages: [...] }, ... }.
 * We iterate the node outputs and return the first non-empty assistant text.
 */
function parseUpdatesChunk(
  namespace: string[],
  payload: unknown,
): OpenWikiRunEvent | null {
  if (!isRecord(payload)) {
    return null;
  }

  for (const nodeOutput of Object.values(payload)) {
    const text = extractMessageText(nodeOutput);

    if (text.length > 0) {
      return {
        source: getStreamSource(namespace),
        type: "text",
        text,
      };
    }
  }

  return null;
}

function extractMessageText(payload: unknown): string {
  return extractMessageTextValue(payload, new Set());
}

function extractMessageTextValue(payload: unknown, seen: Set<object>): string {
  if (typeof payload === "string") {
    return payload;
  }

  if (Array.isArray(payload)) {
    if (payload.length === 2 && isStreamMessageTuplePayload(payload)) {
      return extractMessageTextValue(payload[0], seen);
    }

    for (const item of payload) {
      const text = extractMessageTextValue(item, seen);

      if (text.length > 0) {
        return text;
      }
    }

    return payload.map((item) => extractContentBlockText(item, seen)).join("");
  }

  if (!isRecord(payload) || seen.has(payload)) {
    return "";
  }

  seen.add(payload);

  if (isRecord(payload.chunk)) {
    const text = extractMessageTextValue(payload.chunk, seen);

    if (text.length > 0) {
      return text;
    }
  }

  if (isRecord(payload.message)) {
    const text = extractMessageTextValue(payload.message, seen);

    if (text.length > 0) {
      return text;
    }
  }

  if (!shouldReadMessageRecord(payload)) {
    return "";
  }

  const contentText = extractContentText(payload.content, seen);

  if (contentText.length > 0) {
    return contentText;
  }

  for (const key of [
    "text",
    "output",
    "generations",
    "messages",
    "kwargs",
    "lc_kwargs",
  ]) {
    const text = extractMessageTextValue(payload[key], seen);

    if (text.length > 0) {
      return text;
    }
  }

  return "";
}

function isStreamMessageTuplePayload(payload: unknown[]): boolean {
  const [message, metadata] = payload;

  if (!isRecord(metadata) || !isMessageLikeRecord(message)) {
    return false;
  }

  if (
    "langgraph_node" in metadata ||
    "run_id" in metadata ||
    "tags" in metadata ||
    "metadata" in metadata
  ) {
    return true;
  }

  return (
    "langgraph_node" in message ||
    "checkpoint_ns" in message ||
    "thread_id" in message
  );
}

function isMessageLikeRecord(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }

  return (
    "content" in value ||
    "text" in value ||
    "kwargs" in value ||
    "lc_kwargs" in value ||
    typeof value._getType === "function" ||
    getMessageRole(value) !== null ||
    hasSerializedMessageId(value)
  );
}

function extractContentText(content: unknown, seen: Set<object>): string {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((block) => extractContentBlockText(block, seen))
      .join("");
  }

  if (isRecord(content)) {
    return extractContentBlockText(content, seen);
  }

  return "";
}

function extractContentDeltaText(delta: unknown, seen: Set<object>): string {
  if (typeof delta === "string") {
    return delta;
  }

  if (!isRecord(delta)) {
    return "";
  }

  const type = getStringRecordValue(delta, "type");

  if (type === "text-delta") {
    return typeof delta.text === "string" ? delta.text : "";
  }

  if (type === "block-delta") {
    return extractContentBlockText(delta.fields, seen);
  }

  if (typeof delta.text === "string") {
    return delta.text;
  }

  if (typeof delta.delta === "string") {
    return delta.delta;
  }

  return "";
}

function extractContentBlockText(block: unknown, seen: Set<object>): string {
  if (typeof block === "string") {
    return block;
  }

  if (!isRecord(block)) {
    return "";
  }

  const type = getStringRecordValue(block, "type");

  if (
    type?.includes("tool") ||
    type?.includes("reasoning") ||
    type?.includes("file") ||
    type?.includes("image")
  ) {
    return "";
  }

  for (const key of ["text", "content", "output_text"]) {
    const text = block[key];

    if (typeof text === "string") {
      return text;
    }
  }

  if (isRecord(block.fields)) {
    return extractContentBlockText(block.fields, seen);
  }

  if (isRecord(block.delta)) {
    return extractContentDeltaText(block.delta, seen);
  }

  return "";
}

function shouldReadMessageRecord(value: Record<string, unknown>): boolean {
  const role = getMessageRole(value);

  return role === null || role === "ai" || role === "assistant";
}

function getMessageRole(value: Record<string, unknown>): string | null {
  for (const key of ["role", "type"]) {
    const role = getStringRecordValue(value, key);

    if (isMessageRole(role)) {
      return role;
    }
  }

  const serializedType = getSerializedMessageType(value);

  if (serializedType === "AIMessage" || serializedType === "AIMessageChunk") {
    return "ai";
  }

  if (
    serializedType === "HumanMessage" ||
    serializedType === "SystemMessage" ||
    serializedType === "ToolMessage"
  ) {
    return serializedType.replace("Message", "").toLowerCase();
  }

  const getType = value._getType;

  if (typeof getType !== "function") {
    return null;
  }

  try {
    const role: unknown = getType.call(value);

    return isMessageRole(role) ? role : null;
  } catch {
    return null;
  }
}

function hasSerializedMessageId(value: Record<string, unknown>): boolean {
  return getSerializedMessageType(value) !== null;
}

function getSerializedMessageType(
  value: Record<string, unknown>,
): string | null {
  if (!Array.isArray(value.id)) {
    return null;
  }

  return (
    value.id
      .filter((part): part is string => typeof part === "string")
      .at(-1) ?? null
  );
}

function isMessageRole(value: unknown): value is string {
  return (
    value === "ai" ||
    value === "assistant" ||
    value === "human" ||
    value === "system" ||
    value === "tool"
  );
}

function parseToolStreamEvent(payload: unknown): OpenWikiRunEvent | null {
  if (!isRecord(payload)) {
    return null;
  }

  const event = getStringRecordValue(payload, "event");
  const name = getStringRecordValue(payload, "name") ?? "tool";
  const id = getStringRecordValue(payload, "toolCallId") ?? name;

  if (event === "on_tool_start") {
    return {
      type: "tool_start",
      call: sanitizeDiagnosticText(
        `${formatToolCallName(name)}(${formatToolArgs(payload.input)})`,
      ),
      id,
      input: payload.input,
      name,
    };
  }

  if (event === "on_tool_end" || event === "on_tool_error") {
    return {
      type: "tool_end",
      id,
      name,
      status: event === "on_tool_error" ? "error" : "finished",
    };
  }

  return null;
}

const MODEL_REQUEST_NAMESPACE_PREFIX = "model_request:";

/**
 * Classifies a stream namespace. DeepAgents wraps the primary model call in a
 * single model_request namespace, while deeper namespaces still represent
 * subgraphs whose prose should stay hidden from the main transcript.
 */
function getStreamSource(namespace: unknown): "main" | "subgraph" {
  if (
    Array.isArray(namespace) &&
    namespace.length === 1 &&
    typeof namespace[0] === "string" &&
    namespace[0].startsWith(MODEL_REQUEST_NAMESPACE_PREFIX)
  ) {
    return "main";
  }

  return Array.isArray(namespace) && namespace.length > 0 ? "subgraph" : "main";
}

function formatToolCallName(name: string): string {
  return name === "execute" ? "Execute" : name;
}

function formatToolArgs(input: unknown): string {
  const value = parseStringifiedJson(input);

  // Checked ahead of isRecord: arrays are `typeof "object"` and non-null, so
  // the record branch would otherwise claim them and render `0=…, 1=…`.
  if (Array.isArray(value)) {
    return value.map(formatToolValue).join(", ");
  }

  if (isRecord(value)) {
    return Object.entries(value)
      .map(([key, argValue]) => `${key}=${formatToolValue(argValue)}`)
      .join(", ");
  }

  if (value === undefined || value === null) {
    return "";
  }

  return formatToolValue(value);
}

function formatToolValue(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

function parseStringifiedJson(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function getStringRecordValue(
  value: Record<string, unknown>,
  key: string,
): string | null {
  return typeof value[key] === "string" ? value[key] : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function describeStreamChunkShape(chunk: unknown): string {
  if (Array.isArray(chunk)) {
    return `array(length=${chunk.length}, items=${chunk
      .slice(0, 3)
      .map(describeValueShape)
      .join(",")})`;
  }

  return describeValueShape(chunk);
}

function describeValueShape(value: unknown): string {
  if (Array.isArray(value)) {
    return `array(length=${value.length})`;
  }

  if (isRecord(value)) {
    const keys = Object.keys(value);
    const suffix = keys.length > 8 ? ",..." : "";

    return `object(keys=${keys.slice(0, 8).join(",")}${suffix})`;
  }

  return typeof value;
}

function formatEnvironmentDebug(): string {
  return DEBUG_ENV_KEYS.map(
    (key) => `${key}:${formatEnvironmentDebugValue(key, process.env[key])}`,
  ).join(" ");
}

const PROVIDER_API_KEY_ENV_KEY_SET = new Set(PROVIDER_API_KEY_ENV_KEYS);

export function formatEnvironmentDebugValue(
  key: string,
  value: string | undefined,
): string {
  if (value === undefined) {
    return "unset";
  }

  if (key === "LANGCHAIN_ENDPOINT" || key.endsWith("_BASE_URL")) {
    return formatUrlDebugValue(value);
  }

  if (
    key === OPENWIKI_MODEL_ID_ENV_KEY ||
    key === OPENWIKI_PROVIDER_ENV_KEY ||
    key === OPENWIKI_MAX_OUTPUT_TOKENS_ENV_KEY ||
    key === OPENWIKI_PROVIDER_RETRY_ATTEMPTS_ENV_KEY ||
    key === OPENWIKI_OPENROUTER_MAX_TOKENS_ENV_KEY ||
    key === OPENAI_COMPATIBLE_STREAMING_ENV_KEY
  ) {
    return `set(value=${JSON.stringify(value)})`;
  }

  if (isSecretLikeKey(key) || PROVIDER_API_KEY_ENV_KEY_SET.has(key)) {
    return `set(length=${value.length})`;
  }

  if (value.length <= 10) {
    return `set(length=${value.length})`;
  }

  return `set(length=${value.length}, preview=${JSON.stringify(
    `${value.slice(0, 6)}...${value.slice(-4)}`,
  )})`;
}

function formatUrlDebugValue(value: string): string {
  try {
    const url = new URL(value);
    const redacted: string[] = [];

    if (url.username || url.password) {
      redacted.push("auth");
      url.username = "";
      url.password = "";
    }

    if (url.search) {
      redacted.push("query");
      url.search = "";
    }

    if (url.hash) {
      redacted.push("hash");
      url.hash = "";
    }

    const redactionSuffix =
      redacted.length > 0 ? `, redacted=${redacted.join("+")}` : "";

    return `set(url=${JSON.stringify(url.toString())}${redactionSuffix})`;
  } catch {
    return `set(length=${value.length}, preview=${JSON.stringify(
      `${value.slice(0, 6)}...${value.slice(-4)}`,
    )})`;
  }
}
