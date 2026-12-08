import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const OPEN_WIKI_DIR = "openwiki";
export const PAGE_MANIFEST_PATH = `${OPEN_WIKI_DIR}/.page-manifest.json`;
export const UPDATE_METADATA_PATH = `${OPEN_WIKI_DIR}/.last-update.json`;

export const BASETEN_API_KEY_ENV_KEY = "BASETEN_API_KEY";
export const BASETEN_BASE_URL_ENV_KEY = "BASETEN_BASE_URL";
export const ANTHROPIC_BASE_URL_ENV_KEY = "ANTHROPIC_BASE_URL";
export const FIREWORKS_API_KEY_ENV_KEY = "FIREWORKS_API_KEY";
export const FIREWORKS_BASE_URL_ENV_KEY = "FIREWORKS_BASE_URL";
export const MISTRAL_API_KEY_ENV_KEY = "MISTRAL_API_KEY";
export const MISTRAL_BASE_URL_ENV_KEY = "MISTRAL_BASE_URL";
export const NEBIUS_API_KEY_ENV_KEY = "NEBIUS_API_KEY";
export const NVIDIA_API_KEY_ENV_KEY = "NVIDIA_API_KEY";
export const NVIDIA_BASE_URL_ENV_KEY = "NVIDIA_BASE_URL";
export const OPENAI_API_KEY_ENV_KEY = "OPENAI_API_KEY";
export const OPENAI_BASE_URL_ENV_KEY = "OPENAI_BASE_URL";
export const OPENAI_COMPATIBLE_API_KEY_ENV_KEY = "OPENAI_COMPATIBLE_API_KEY";
export const OPENAI_COMPATIBLE_BASE_URL_ENV_KEY = "OPENAI_COMPATIBLE_BASE_URL";
export const OPENAI_COMPATIBLE_STREAMING_ENV_KEY =
  "OPENWIKI_OPENAI_COMPATIBLE_STREAMING";
export const OPENAI_COMPATIBLE_USE_RESPONSES_API_ENV_KEY =
  "OPENWIKI_OPENAI_COMPATIBLE_USE_RESPONSES_API";
export const OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED_ENV_KEY =
  "OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED";
export const OPENAI_COMPATIBLE_STREAM_MESSAGES_ENV_KEY =
  "OPENWIKI_OPENAI_COMPATIBLE_STREAM_MESSAGES";
export const ANTHROPIC_API_KEY_ENV_KEY = "ANTHROPIC_API_KEY";
export const OPENROUTER_API_KEY_ENV_KEY = "OPENROUTER_API_KEY";
export const OPENWIKI_OPENROUTER_PROVIDER_ONLY_ENV_KEY =
  "OPENWIKI_OPENROUTER_PROVIDER_ONLY";
export const OPENWIKI_OPENROUTER_MAX_TOKENS_ENV_KEY =
  "OPENWIKI_OPENROUTER_MAX_TOKENS";
export const OPENWIKI_MAX_OUTPUT_TOKENS_ENV_KEY = "OPENWIKI_MAX_OUTPUT_TOKENS";
export const OPENWIKI_PROVIDER_ENV_KEY = "OPENWIKI_PROVIDER";
export const OPENWIKI_MODEL_ID_ENV_KEY = "OPENWIKI_MODEL_ID";
export const OPENWIKI_PROVIDER_RETRY_ATTEMPTS_ENV_KEY =
  "OPENWIKI_PROVIDER_RETRY_ATTEMPTS";
export const OPENWIKI_REASONING_EFFORT_ENV_KEY = "OPENWIKI_REASONING_EFFORT";
export const OPENWIKI_LANGUAGE_ENV_KEY = "OPENWIKI_LANGUAGE";
export const DEFAULT_PROVIDER_RETRY_ATTEMPTS = 3;
/**
 * Model retry count used when several page workers share one provider key and
 * no explicit `OPENWIKI_PROVIDER_RETRY_ATTEMPTS` override is set. Concurrent
 * workers make transient rate limits the common failure, so they get more
 * headroom than a single sequential worker.
 */
export const PARALLEL_PROVIDER_RETRY_ATTEMPTS = 5;
export const OPENWIKI_PAGE_CONCURRENCY_ENV_KEY = "OPENWIKI_PAGE_CONCURRENCY";
export const DEFAULT_PAGE_CONCURRENCY = 1;
/**
 * Upper bound on concurrent repository page workers. Beyond this a single
 * provider key is rate-limit bound and the progress view stops being readable.
 */
export const MAX_PAGE_CONCURRENCY = 8;
/**
 * Overrides the LangSmith thread one repository run's traces are grouped under,
 * so CI can name it after the change that caused the run.
 */
const OPENWIKI_TRACE_THREAD_ID_ENV_KEY = "OPENWIKI_TRACE_THREAD_ID";
const TRUE_ENV_VALUE = "true";
export const OPENWIKI_GOOGLE_ACCESS_TOKEN_ENV_KEY =
  "OPENWIKI_GOOGLE_ACCESS_TOKEN";
export const OPENWIKI_GOOGLE_CLIENT_ID_ENV_KEY = "OPENWIKI_GOOGLE_CLIENT_ID";
export const OPENWIKI_GOOGLE_CLIENT_SECRET_ENV_KEY =
  "OPENWIKI_GOOGLE_CLIENT_SECRET";
export const OPENWIKI_GOOGLE_REFRESH_TOKEN_ENV_KEY =
  "OPENWIKI_GOOGLE_REFRESH_TOKEN";
export const OPENWIKI_GMAIL_ACCESS_TOKEN_ENV_KEY =
  "OPENWIKI_GMAIL_ACCESS_TOKEN";
export const OPENWIKI_GMAIL_REFRESH_TOKEN_ENV_KEY =
  "OPENWIKI_GMAIL_REFRESH_TOKEN";
export const OPENWIKI_NOTION_MCP_ACCESS_TOKEN_ENV_KEY =
  "OPENWIKI_NOTION_MCP_ACCESS_TOKEN";
export const OPENWIKI_NOTION_MCP_CLIENT_ID_ENV_KEY =
  "OPENWIKI_NOTION_MCP_CLIENT_ID";
export const OPENWIKI_NOTION_MCP_REFRESH_TOKEN_ENV_KEY =
  "OPENWIKI_NOTION_MCP_REFRESH_TOKEN";
export const OPENWIKI_NOTION_TOKEN_ENV_KEY = "OPENWIKI_NOTION_TOKEN";
export const OPENWIKI_SLACK_BOT_TOKEN_ENV_KEY = "OPENWIKI_SLACK_BOT_TOKEN";
export const OPENWIKI_SLACK_CLIENT_ID_ENV_KEY = "OPENWIKI_SLACK_CLIENT_ID";
export const OPENWIKI_SLACK_CLIENT_SECRET_ENV_KEY =
  "OPENWIKI_SLACK_CLIENT_SECRET";
export const OPENWIKI_SLACK_USER_TOKEN_ENV_KEY = "OPENWIKI_SLACK_USER_TOKEN";
export const OPENWIKI_X_ACCESS_TOKEN_ENV_KEY = "OPENWIKI_X_ACCESS_TOKEN";
export const OPENWIKI_X_CLIENT_ID_ENV_KEY = "OPENWIKI_X_CLIENT_ID";
export const OPENWIKI_X_CLIENT_SECRET_ENV_KEY = "OPENWIKI_X_CLIENT_SECRET";
export const OPENWIKI_X_REFRESH_TOKEN_ENV_KEY = "OPENWIKI_X_REFRESH_TOKEN";
export const OPENWIKI_TAVILY_API_KEY_ENV_KEY = "TAVILY_API_KEY";
export const OPENWIKI_BILIBILI_SESSDATA_ENV_KEY = "OPENWIKI_BILIBILI_SESSDATA";
export const OPENWIKI_BILIBILI_BILI_JCT_ENV_KEY = "OPENWIKI_BILIBILI_BILI_JCT";
export const OPENWIKI_BILIBILI_DEDEUSERID_ENV_KEY =
  "OPENWIKI_BILIBILI_DEDEUSERID";
export const DEFAULT_PROVIDER = "openai";

/**
 * Provider ids are open strings validated at runtime against PROVIDER_CONFIGS
 * (see isValidProvider). The registry is generated from the vendored
 * models.dev catalog, so the set of presets is data, not a compile-time union.
 */
export type OpenWikiProvider = string;

export type ProviderModelOption = {
  id: string;
  label: string;
  /** Raw models.dev reasoning effort values; intersected at runtime. */
  reasoning?: readonly string[];
};

type ProviderConfig = {
  /** Environment variable holding the provider's API key. */
  apiKeyEnvKey?: string;
  baseURL?: string;
  /** Environment variable that overrides {@link baseURL}. */
  baseUrlEnvKey?: string;
  /** When true the provider has no default endpoint and must be given one. */
  requiresBaseUrl?: boolean;
  /** False only for local keyless gateways (e.g. LM Studio). Defaults true. */
  requiresApiKey?: boolean;
  /**
   * True for every preset except first-party OpenAI. Enables the
   * OpenAI-compatible fetch normalizer, non-strict tool calling and the
   * gateway-safe streaming default.
   */
  compatibleGateway?: boolean;
  defaultHeaders?: Record<string, string>;
  label: string;
  modelOptions: ProviderModelOption[];
  /** Whether the provider is served through the OpenAI Responses API. */
  responsesApi?: boolean;
};

type CatalogModel = { id: string; label: string; reasoning?: string[] };
type CatalogProvider = {
  id: string;
  label: string;
  apiKeyEnvKey: string;
  baseURL?: string;
  baseUrlEnvKey?: string;
  requiresBaseUrl?: boolean;
  requiresApiKey?: boolean;
  compatibleGateway?: boolean;
  responsesApi?: boolean;
  defaultHeaders?: Record<string, string>;
  models: CatalogModel[];
};
type ModelsCatalog = {
  source: string;
  syncedAt: string;
  providers: CatalogProvider[];
};

/**
 * Vendored models.dev snapshot, regenerated per release by `pnpm sync:models`
 * (scripts/sync-models.mjs) and copied into dist/config by the build. Read via
 * readFileSync because tsconfig has no resolveJsonModule; the same relative
 * lookup works from src (tsx) and dist (built CLI).
 */
const MODELS_CATALOG: ModelsCatalog = JSON.parse(
  readFileSync(
    path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "models-catalog.json",
    ),
    "utf8",
  ),
) as ModelsCatalog;

export const PROVIDER_CONFIGS: Record<string, ProviderConfig> =
  Object.fromEntries(
    MODELS_CATALOG.providers.map((p) => [
      p.id,
      {
        apiKeyEnvKey: p.apiKeyEnvKey,
        ...(p.baseURL ? { baseURL: p.baseURL } : {}),
        ...(p.baseUrlEnvKey ? { baseUrlEnvKey: p.baseUrlEnvKey } : {}),
        ...(p.requiresBaseUrl ? { requiresBaseUrl: true } : {}),
        ...(p.requiresApiKey === false ? { requiresApiKey: false } : {}),
        ...(p.compatibleGateway ? { compatibleGateway: true } : {}),
        ...(p.defaultHeaders ? { defaultHeaders: p.defaultHeaders } : {}),
        label: p.label,
        modelOptions: p.models.map((m) => ({
          id: m.id,
          label: m.label,
          ...(m.reasoning ? { reasoning: m.reasoning } : {}),
        })),
        ...(p.responsesApi ? { responsesApi: true } : {}),
      },
    ]),
  );

/** Menu order is the catalog array order (priority head, then CN, then rest). */
export const SELECTABLE_OPENWIKI_PROVIDERS: string[] =
  Object.keys(PROVIDER_CONFIGS);

export const DEFAULT_MODEL_ID =
  PROVIDER_CONFIGS[DEFAULT_PROVIDER]?.modelOptions[0]?.id ?? "gpt-5.6-terra";

export function getProviderConfig(provider: OpenWikiProvider): ProviderConfig {
  return PROVIDER_CONFIGS[provider];
}

export function getProviderLabel(provider: OpenWikiProvider): string {
  return getProviderConfig(provider).label;
}

export function getProviderApiKeyEnvKey(
  provider: OpenWikiProvider,
): string | undefined {
  return getProviderConfig(provider).apiKeyEnvKey;
}

/**
 * Return whether a provider needs a static API key in the supplied environment.
 * Local keyless gateways (requiresApiKey: false) never do.
 */
export function providerRequiresApiKey(
  provider: OpenWikiProvider,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  void env;
  const config = getProviderConfig(provider);
  return config.requiresApiKey !== false && config.apiKeyEnvKey !== undefined;
}

/**
 * Return whether a provider is usable right now: a stored API key, or a
 * keyless local endpoint. A base URL alone is not a credential.
 */
export function hasProviderCredential(
  provider: OpenWikiProvider,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const config = getProviderConfig(provider);
  if (config.requiresApiKey === false) {
    return true;
  }
  return Boolean(config.apiKeyEnvKey && env[config.apiKeyEnvKey]?.trim());
}

export function providerUsesResponsesApi(
  provider: OpenWikiProvider,
  modelId: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  void modelId;
  if (provider === "openai-compatible") {
    return resolveOpenAiCompatibleUseResponsesApi(env);
  }

  return getProviderConfig(provider).responsesApi === true;
}

export function providerUsesStreaming(provider: OpenWikiProvider): boolean {
  if (provider === "openai-compatible") {
    return resolveOpenAiCompatibleStreaming();
  }

  return false;
}

/**
 * Returns the first required-but-unset environment variable for a provider, or
 * `null` when the provider can proceed. Base URL requirements are checked
 * separately via {@link providerRequiresBaseUrl}.
 */
export function getMissingProviderEnvKey(
  provider: OpenWikiProvider,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const config = getProviderConfig(provider);

  if (
    providerRequiresApiKey(provider, env) &&
    config.apiKeyEnvKey &&
    !env[config.apiKeyEnvKey]?.trim()
  ) {
    return config.apiKeyEnvKey;
  }

  return null;
}

/**
 * A human-readable hint for providers whose credentials live outside the
 * OpenWiki env file, appended to missing-credential error messages.
 */
export function getProviderCredentialHint(
  provider: OpenWikiProvider,
): string | null {
  void provider;
  return null;
}

/**
 * Resolves the base URL for a provider, preferring an alternative base URL from
 * the provider's configured environment variable over the built-in default.
 * Returns `undefined` when neither is set, so callers fall back to the SDK's
 * own default endpoint.
 */
export function resolveProviderBaseUrl(
  provider: OpenWikiProvider,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const config = getProviderConfig(provider);
  const override = config.baseUrlEnvKey ? env[config.baseUrlEnvKey] : undefined;
  const trimmedOverride = override?.trim();

  if (trimmedOverride) {
    return trimmedOverride;
  }

  return config.baseURL;
}

export function getProviderBaseUrlEnvKey(
  provider: OpenWikiProvider,
): string | undefined {
  return getProviderConfig(provider).baseUrlEnvKey;
}

export function providerRequiresBaseUrl(provider: OpenWikiProvider): boolean {
  return getProviderConfig(provider).requiresBaseUrl === true;
}

export function isValidBaseUrl(value: string): boolean {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return false;
  }

  try {
    const url = new URL(trimmed);

    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function getProviderBaseUrlWarnings(
  provider: OpenWikiProvider,
  value: string,
): string[] {
  if (!isValidBaseUrl(value)) {
    return ["invalid base URL"];
  }

  if (provider === "openai-compatible" && isChatCompletionsEndpointUrl(value)) {
    return ["use API root URL, not /chat/completions endpoint"];
  }

  return [];
}

export function isValidProviderBaseUrl(
  provider: OpenWikiProvider,
  value: string,
): boolean {
  return getProviderBaseUrlWarnings(provider, value).length === 0;
}

function isChatCompletionsEndpointUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    const normalizedPath = url.pathname.replace(/\/+$/u, "").toLowerCase();

    return normalizedPath.endsWith("/chat/completions");
  } catch {
    return false;
  }
}

export function getProviderModelOptions(
  provider: OpenWikiProvider,
): ProviderModelOption[] {
  return getProviderConfig(provider).modelOptions;
}

export function getDefaultModelId(provider: OpenWikiProvider): string {
  return getProviderModelOptions(provider)[0]?.id ?? DEFAULT_MODEL_ID;
}

// Returns the list of built-in providers whose known model options include the
// given model ID by exact match, excluding the provider passed in. Used to warn
// when a saved model plainly belongs to a different provider (e.g. an Anthropic
// model left over while the provider is now OpenAI). Exact matching avoids false
// positives from namespaced overlaps such as OpenRouter's "anthropic/claude-...".
// Returns an empty array for custom/unknown model IDs, so gateway and
// OpenAI-compatible model names are never flagged.
export function getProvidersForKnownModelId(
  modelId: string,
  excludeProvider: OpenWikiProvider,
): OpenWikiProvider[] {
  const normalized = normalizeModelId(modelId);
  const providers: OpenWikiProvider[] = [];

  for (const provider of Object.keys(PROVIDER_CONFIGS)) {
    if (provider === excludeProvider) {
      continue;
    }
    if (
      getProviderModelOptions(provider).some(
        (option) => option.id === normalized,
      )
    ) {
      providers.push(provider);
    }
  }

  return providers;
}

// True when the model ID is a known model of some other provider and is NOT a
// known model of the configured provider — a clear provider/model mismatch.
export function isModelIdForOtherProvider(
  modelId: string,
  provider: OpenWikiProvider,
): boolean {
  const normalized = normalizeModelId(modelId);
  const isKnownForProvider = getProviderModelOptions(provider).some(
    (option) => option.id === normalized,
  );

  if (isKnownForProvider) {
    return false;
  }

  return getProvidersForKnownModelId(normalized, provider).length > 0;
}

export function normalizeProvider(
  value: string | null | undefined,
): OpenWikiProvider | null {
  if (value === undefined || value === null) {
    return null;
  }

  const provider = value.trim().toLowerCase();

  return isValidProvider(provider) ? provider : null;
}

export function isValidProvider(value: string): value is OpenWikiProvider {
  return value in PROVIDER_CONFIGS;
}

export function resolveConfiguredProvider(
  env: NodeJS.ProcessEnv = process.env,
): OpenWikiProvider {
  const explicit = normalizeProvider(env[OPENWIKI_PROVIDER_ENV_KEY]);
  if (explicit) {
    return explicit;
  }

  for (const provider of SELECTABLE_OPENWIKI_PROVIDERS) {
    const key = getProviderApiKeyEnvKey(provider);
    if (key && env[key]?.trim()) {
      return provider;
    }
  }

  return DEFAULT_PROVIDER;
}

export function resolveMaxOutputTokens(
  env: NodeJS.ProcessEnv = process.env,
): number | undefined {
  const rawMaxOutputTokens = env[OPENWIKI_MAX_OUTPUT_TOKENS_ENV_KEY];

  if (rawMaxOutputTokens === undefined) {
    return undefined;
  }

  const maxOutputTokens = rawMaxOutputTokens.trim();

  if (!/^[1-9]\d*$/u.test(maxOutputTokens)) {
    throw new Error(
      `Invalid ${OPENWIKI_MAX_OUTPUT_TOKENS_ENV_KEY}. Expected a positive integer.`,
    );
  }

  const parsedMaxOutputTokens = Number(maxOutputTokens);

  if (!Number.isSafeInteger(parsedMaxOutputTokens)) {
    throw new Error(
      `Invalid ${OPENWIKI_MAX_OUTPUT_TOKENS_ENV_KEY}. Expected a positive integer.`,
    );
  }

  return parsedMaxOutputTokens;
}

/**
 * Resolves the LangSmith thread id shared by one repository run's planner and
 * page workers, so their separate traces group into one thread.
 *
 * @param runId - The durable run's id, stable across a resumed run.
 * @param env - Process environment to read.
 * @returns The trimmed override when set and non-empty, else `runId`.
 */
export function resolveTraceThreadId(
  runId: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env[OPENWIKI_TRACE_THREAD_ID_ENV_KEY]?.trim();
  return override ? override : runId;
}

/**
 * Resolves how many repository page workers may run at once.
 *
 * @param env - Process environment to read.
 * @returns Integer from 1 to {@link MAX_PAGE_CONCURRENCY}; 1 when unset.
 */
export function resolvePageConcurrency(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const rawConcurrency = env[OPENWIKI_PAGE_CONCURRENCY_ENV_KEY];

  if (rawConcurrency === undefined) {
    return DEFAULT_PAGE_CONCURRENCY;
  }

  const concurrency = rawConcurrency.trim();
  const invalid = new Error(
    `Invalid ${OPENWIKI_PAGE_CONCURRENCY_ENV_KEY}. Expected an integer from 1 to ${MAX_PAGE_CONCURRENCY}.`,
  );

  if (!/^[1-9]\d*$/u.test(concurrency)) {
    throw invalid;
  }

  const parsedConcurrency = Number(concurrency);

  if (
    !Number.isSafeInteger(parsedConcurrency) ||
    parsedConcurrency > MAX_PAGE_CONCURRENCY
  ) {
    throw invalid;
  }

  return parsedConcurrency;
}

/**
 * Resolves the provider retry count for model calls.
 *
 * An explicit `OPENWIKI_PROVIDER_RETRY_ATTEMPTS` always wins. When unset, a
 * run with more than one page worker gets {@link PARALLEL_PROVIDER_RETRY_ATTEMPTS}
 * because concurrent workers make transient rate limits the common failure.
 *
 * @param env - Process environment to read.
 * @param options - Resolved page concurrency for the run, when known.
 * @returns Positive integer retry count.
 */
export function resolveProviderRetryAttempts(
  env: NodeJS.ProcessEnv = process.env,
  options: { pageConcurrency?: number } = {},
): number {
  const rawRetryAttempts = env[OPENWIKI_PROVIDER_RETRY_ATTEMPTS_ENV_KEY];

  if (rawRetryAttempts === undefined) {
    return (options.pageConcurrency ?? DEFAULT_PAGE_CONCURRENCY) > 1
      ? PARALLEL_PROVIDER_RETRY_ATTEMPTS
      : DEFAULT_PROVIDER_RETRY_ATTEMPTS;
  }

  const retryAttempts = rawRetryAttempts.trim();

  if (!/^[1-9]\d*$/u.test(retryAttempts)) {
    throw new Error(
      `Invalid ${OPENWIKI_PROVIDER_RETRY_ATTEMPTS_ENV_KEY}. Expected a positive integer.`,
    );
  }

  const parsedRetryAttempts = Number(retryAttempts);

  if (!Number.isSafeInteger(parsedRetryAttempts)) {
    throw new Error(
      `Invalid ${OPENWIKI_PROVIDER_RETRY_ATTEMPTS_ENV_KEY}. Expected a positive integer.`,
    );
  }

  return parsedRetryAttempts;
}

export function resolveOpenRouterProviderOnly(
  env: NodeJS.ProcessEnv = process.env,
): string[] | undefined {
  const rawProviderOnly = env[OPENWIKI_OPENROUTER_PROVIDER_ONLY_ENV_KEY];

  if (rawProviderOnly === undefined) {
    return undefined;
  }

  const providers = rawProviderOnly
    .split(",")
    .map((provider) => provider.trim())
    .filter((provider) => provider.length > 0);

  return providers.length > 0 ? providers : undefined;
}

export function resolveOpenAiCompatibleUseResponsesApi(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (
    env[OPENAI_COMPATIBLE_USE_RESPONSES_API_ENV_KEY]?.trim().toLowerCase() ===
    TRUE_ENV_VALUE
  );
}

export function resolveOpenAiCompatibleReasoningEffortSupported(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (
    env[
      OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED_ENV_KEY
    ]?.trim().toLowerCase() === TRUE_ENV_VALUE
  );
}

// Opt-in to keep "messages" stream mode for openai-compatible endpoints.
//
// The "messages" stream mode makes @langchain/core route `.invoke()`
// through `_streamResponseChunks` chunk aggregation. Providers that emit
// reasoning deltas before the first `role: "assistant"` delta (z.ai GLM
// via https://api.z.ai/api/coding/paas/v4) aggregate to a
// ChatMessageChunk instead of an AIMessage, which the agent loop's
// wrapModelCall validator rejects ("expected AIMessage or Command, got
// object" — issue #659). Dropping "messages" forces the non-streaming
// `_generate` path, which returns a proper AIMessage at the cost of
// live token streaming in the TUI. Endpoints known to emit a
// role:"assistant" first delta can opt back in with the env below.
export function resolveOpenAiCompatibleStreamMessages(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (
    env[OPENAI_COMPATIBLE_STREAM_MESSAGES_ENV_KEY]?.trim().toLowerCase() ===
    TRUE_ENV_VALUE
  );
}

// Some OpenAI-compatible gateways only serve the streaming transport: a
// non-streaming request either gets rejected ("Stream must be set to true") or
// returns HTTP 200 with empty content. DeepAgents' agent node issues
// non-streaming `.invoke()` calls internally, so those deployments fail
// silently — the run finishes with a blank wiki and no error. Opting in forces
// the streaming transport for every generation.
//
// This is the HTTP transport, a different axis from the stream mode above:
// OPENWIKI_OPENAI_COMPATIBLE_STREAM_MESSAGES controls how LangGraph surfaces a
// run in the TUI, while this controls whether the request itself is sent as SSE.
//
// It stays opt-in because this provider points at arbitrary third-party
// endpoints, where SSE is not guaranteed to survive proxies and load balancers.
export function resolveOpenAiCompatibleStreaming(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (
    env[OPENAI_COMPATIBLE_STREAMING_ENV_KEY]?.trim().toLowerCase() ===
    TRUE_ENV_VALUE
  );
}

// Caps per-request output tokens for OpenRouter. Without a cap, OpenRouter's
// credit pre-check budgets for the model's full advertised output ceiling and
// rejects the request with 402 when the balance can't cover that worst case.
// Setting a cap trades those hard 402 failures for possible truncation
// (finish_reason "length") when a generation genuinely needs more tokens.
/**
 * Resolves the legacy OpenRouter-specific output-token cap.
 *
 * This setting remains supported so existing installations keep their
 * provider-specific credit limit. New configuration should use
 * {@link OPENWIKI_MAX_OUTPUT_TOKENS_ENV_KEY} unless OpenRouter intentionally
 * needs a different cap from every other provider.
 *
 * @param env - Environment containing the optional legacy setting.
 * @returns The configured positive integer, or `undefined` when unset.
 */
export function resolveOpenRouterMaxTokens(
  env: NodeJS.ProcessEnv = process.env,
): number | undefined {
  return resolvePositiveIntegerSetting(
    OPENWIKI_OPENROUTER_MAX_TOKENS_ENV_KEY,
    env,
  );
}

/**
 * Resolves the per-request output-token cap for the selected provider.
 *
 * OpenWiki exposes one provider-neutral setting because a run constructs only
 * one model. OpenRouter's older provider-specific setting takes precedence on
 * OpenRouter runs so existing low-balance configurations remain unchanged.
 *
 * @param provider - Provider selected for the current run.
 * @param env - Environment containing optional output-token settings.
 * @returns The configured positive integer, or `undefined` when unset.
 */
export function resolveConfiguredMaxOutputTokens(
  provider: OpenWikiProvider,
  env: NodeJS.ProcessEnv = process.env,
): number | undefined {
  if (
    provider === "openrouter" &&
    env[OPENWIKI_OPENROUTER_MAX_TOKENS_ENV_KEY] !== undefined
  ) {
    return resolveOpenRouterMaxTokens(env);
  }

  return resolveMaxOutputTokens(env);
}

/**
 * Parses an optional positive-integer environment setting without accepting
 * alternate numeric spellings such as fractions, exponents, or hexadecimal.
 *
 * @param envKey - Environment variable being parsed for error reporting.
 * @param env - Environment containing the optional setting.
 * @returns The parsed safe integer, or `undefined` when unset.
 */
function resolvePositiveIntegerSetting(
  envKey: string,
  env: NodeJS.ProcessEnv,
): number | undefined {
  const rawMaxTokens = env[envKey];

  if (rawMaxTokens === undefined) {
    return undefined;
  }

  const maxTokens = rawMaxTokens.trim();

  if (!/^[1-9]\d*$/u.test(maxTokens)) {
    throw new Error(`Invalid ${envKey}. Expected a positive integer.`);
  }

  const parsedMaxTokens = Number(maxTokens);

  if (!Number.isSafeInteger(parsedMaxTokens)) {
    throw new Error(`Invalid ${envKey}. Expected a positive integer.`);
  }

  return parsedMaxTokens;
}

export function normalizeModelId(value: string): string {
  return value.trim();
}

export function isValidModelId(value: string): boolean {
  const modelId = normalizeModelId(value);

  return (
    modelId.length > 0 &&
    modelId.length <= 120 &&
    // Leading @ for Cloudflare Workers AI ids (@cf/...); interior @ for
    // Vertex AI @-versioned ids (e.g. claude-sonnet-4-5@20250929); leading ~
    // for OpenRouter auto-routing aliases (~anthropic/claude-sonnet-latest).
    /^[@~A-Za-z0-9][A-Za-z0-9._:/@+,~-]*$/u.test(modelId) &&
    !modelId.includes("://")
  );
}

// Derived at runtime from package.json (single source of truth) rather than
// hardcoded here; re-exported so existing importers of `OPENWIKI_VERSION` are
// unchanged.
export { OPENWIKI_VERSION } from "../version.js";
