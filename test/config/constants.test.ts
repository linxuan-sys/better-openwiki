import { describe, expect, test } from "vitest";
import {
  DEFAULT_MODEL_ID,
  DEFAULT_PAGE_CONCURRENCY,
  DEFAULT_PROVIDER_RETRY_ATTEMPTS,
  MAX_PAGE_CONCURRENCY,
  PARALLEL_PROVIDER_RETRY_ATTEMPTS,
  DEFAULT_PROVIDER,
  getDefaultModelId,
  getProviderBaseUrlWarnings,
  getMissingProviderEnvKey,
  getProviderApiKeyEnvKey,
  getProviderCredentialHint,
  getProviderModelOptions,
  getProvidersForKnownModelId,
  isModelIdForOtherProvider,
  isValidBaseUrl,
  isValidProviderBaseUrl,
  isValidModelId,
  isValidProvider,
  normalizeModelId,
  normalizeProvider,
  providerRequiresApiKey,
  resolveConfiguredMaxOutputTokens,
  providerUsesStreaming,
  resolveConfiguredProvider,
  resolveMaxOutputTokens,
  resolveOpenAiCompatibleReasoningEffortSupported,
  resolveOpenAiCompatibleStreaming,
  resolveOpenAiCompatibleUseResponsesApi,
  resolveOpenRouterMaxTokens,
  resolveOpenRouterProviderOnly,
  resolveProviderBaseUrl,
  resolvePageConcurrency,
  resolveTraceThreadId,
  resolveProviderRetryAttempts,
  SELECTABLE_OPENWIKI_PROVIDERS,
  getProviderConfig,
} from "../../src/config/constants.ts";
import {
  getReasoningCapability,
  resolveReasoningConfig,
  REASONING_EFFORT_VALUES,
} from "../../src/config/reasoning.ts";

describe("vendored models.dev catalog", () => {
  test("exposes a large OpenAI-compatible provider set plus the custom entry", () => {
    expect(SELECTABLE_OPENWIKI_PROVIDERS.length).toBeGreaterThan(200);
    expect(SELECTABLE_OPENWIKI_PROVIDERS).toContain("openai-compatible");
    expect(SELECTABLE_OPENWIKI_PROVIDERS.slice(0, 4)).toEqual([
      "openai",
      "anthropic",
      "gemini",
      "openrouter",
    ]);
  });

  test("keeps Chinese providers early and ASCII-labelled", () => {
    const head = SELECTABLE_OPENWIKI_PROVIDERS.slice(0, 12);
    expect(head).toContain("deepseek");
    expect(head).toContain("zhipuai");
    expect(getProviderConfig("zhipuai")?.label).toBe("Z.ai");
    for (const id of SELECTABLE_OPENWIKI_PROVIDERS) {
      const label = getProviderConfig(id)?.label ?? "";
      expect(/^[\x20-\x7e]*$/.test(label)).toBe(true);
    }
  });

  test("pins hand-verified compatible surfaces", () => {
    expect(resolveProviderBaseUrl("deepseek", {})).toBe(
      "https://api.deepseek.com/v1",
    );
    expect(resolveProviderBaseUrl("anthropic", {})).toBe(
      "https://api.anthropic.com/v1/",
    );
    expect(resolveProviderBaseUrl("gemini", {})).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai/",
    );
    expect(resolveProviderBaseUrl("openrouter", {})).toBe(
      "https://openrouter.ai/api/v1",
    );
  });

  test("the custom entry is baseURL + key + free-text model id", () => {
    const custom = getProviderConfig("openai-compatible");
    expect(custom?.requiresBaseUrl).toBe(true);
    expect(custom?.baseUrlEnvKey).toBe("OPENAI_COMPATIBLE_BASE_URL");
    expect(custom?.apiKeyEnvKey).toBe("OPENAI_COMPATIBLE_API_KEY");
    expect(custom?.modelOptions).toEqual([]);
  });

  test("local keyless runtimes are presets without an API key", () => {
    expect(providerRequiresApiKey("lmstudio")).toBe(false);
    expect(getMissingProviderEnvKey("lmstudio", {})).toBeNull();
  });
});

describe("isValidModelId", () => {
  test("accepts normal provider/model ids", () => {
    expect(isValidModelId("claude-opus-4-8")).toBe(true);
    expect(isValidModelId("z-ai/glm-5.2")).toBe(true);
    expect(isValidModelId("accounts/fireworks/models/glm-5p2")).toBe(true);
    expect(isValidModelId("gpt-5.4-mini")).toBe(true);
    expect(isValidModelId("nvidia/nemotron-3-super-120b-a12b")).toBe(true);
  });

  test("accepts comma-bearing gateway/proxy routing ids", () => {
    expect(isValidModelId("deepseek,deepseek-v4-pro")).toBe(true);
  });

  test("accepts Cloudflare Workers AI model ids with leading '@'", () => {
    expect(isValidModelId("@cf/meta/llama-3-8b-instruct")).toBe(true);
  });

  test("accepts OpenRouter auto-routing aliases with leading '~'", () => {
    expect(isValidModelId("~anthropic/claude-sonnet-latest")).toBe(true);
    expect(isValidModelId("~deepseek/deepseek-flash-latest:tee")).toBe(true);
  });

  test("rejects empty, whitespace-only, and over-long ids", () => {
    expect(isValidModelId("")).toBe(false);
    expect(isValidModelId("   ")).toBe(false);
    expect(isValidModelId("a".repeat(121))).toBe(false);
    expect(isValidModelId("a".repeat(120))).toBe(true);
  });

  test("rejects ids containing a scheme (://)", () => {
    expect(isValidModelId("http://evil.example/model")).toBe(false);
  });

  test("rejects ids starting with a disallowed non-alphanumeric character", () => {
    expect(isValidModelId("-leading-dash")).toBe(false);
    expect(isValidModelId("/leading-slash")).toBe(false);
  });

  test("normalizeModelId trims surrounding whitespace", () => {
    expect(normalizeModelId("  claude-opus-4-8  ")).toBe("claude-opus-4-8");
  });
});

describe("normalizeProvider / isValidProvider", () => {
  test("normalizes case and whitespace to a catalog provider", () => {
    expect(normalizeProvider("  Anthropic ")).toBe("anthropic");
    expect(normalizeProvider("OPENROUTER")).toBe("openrouter");
    expect(normalizeProvider(" DeepSeek ")).toBe("deepseek");
  });

  test("returns null for unknown or nullish providers", () => {
    expect(normalizeProvider("bogus")).toBeNull();
    expect(normalizeProvider(null)).toBeNull();
    expect(normalizeProvider(undefined)).toBeNull();
  });

  test("isValidProvider is a type guard over the catalog set", () => {
    expect(isValidProvider("anthropic")).toBe(true);
    expect(isValidProvider("openai-compatible")).toBe(true);
    expect(isValidProvider("deepseek")).toBe(true);
    expect(isValidProvider("gemini")).toBe(true);
    expect(isValidProvider("nope")).toBe(false);
    // Removed native-SDK providers are no longer selectable.
    expect(isValidProvider("bedrock")).toBe(false);
    expect(isValidProvider("gemini-enterprise")).toBe(false);
    expect(isValidProvider("openai-chatgpt")).toBe(false);
    expect(isValidProvider("bob")).toBe(false);
  });
});

describe("resolveConfiguredProvider", () => {
  test("honors an explicit OPENWIKI_PROVIDER", () => {
    expect(resolveConfiguredProvider({ OPENWIKI_PROVIDER: "deepseek" })).toBe(
      "deepseek",
    );
  });

  test("auto-selects a catalog provider from its API key env", () => {
    expect(resolveConfiguredProvider({ DEEPSEEK_API_KEY: "x" })).toBe(
      "deepseek",
    );
    expect(resolveConfiguredProvider({ OPENROUTER_API_KEY: "x" })).toBe(
      "openrouter",
    );
    expect(resolveConfiguredProvider({ NVIDIA_API_KEY: "x" })).toBe("nvidia");
    expect(resolveConfiguredProvider({ MISTRAL_API_KEY: "x" })).toBe("mistral");
  });

  test("falls back to the default provider when nothing is configured", () => {
    expect(resolveConfiguredProvider({})).toBe(DEFAULT_PROVIDER);
  });

  test("ignores an invalid OPENWIKI_PROVIDER value", () => {
    expect(resolveConfiguredProvider({ OPENWIKI_PROVIDER: "bogus" })).toBe(
      DEFAULT_PROVIDER,
    );
  });
});

describe("resolveProviderBaseUrl", () => {
  test("prefers a non-empty env override over the catalog default", () => {
    expect(
      resolveProviderBaseUrl("deepseek", {
        DEEPSEEK_BASE_URL: "https://gateway.example/deepseek",
      }),
    ).toBe("https://gateway.example/deepseek");
    expect(
      resolveProviderBaseUrl("openrouter", {
        OPENROUTER_BASE_URL: "https://us.openrouter.ai/api/v1",
      }),
    ).toBe("https://us.openrouter.ai/api/v1");
  });

  test("ignores a whitespace-only override", () => {
    expect(
      resolveProviderBaseUrl("openrouter", { OPENROUTER_BASE_URL: "   " }),
    ).toBe("https://openrouter.ai/api/v1");
  });

  test("returns undefined for a provider with no default and no override", () => {
    expect(resolveProviderBaseUrl("openai", {})).toBe(
      "https://api.openai.com/v1",
    );
    expect(resolveProviderBaseUrl("openai-compatible", {})).toBeUndefined();
  });
});

describe("resolveTraceThreadId", () => {
  test("defaults to the run id", () => {
    expect(resolveTraceThreadId("run-1", {})).toBe("run-1");
  });

  test("prefers a trimmed OPENWIKI_TRACE_THREAD_ID", () => {
    expect(
      resolveTraceThreadId("run-1", {
        OPENWIKI_TRACE_THREAD_ID: " ingest-a1 ",
      }),
    ).toBe("ingest-a1");
  });

  test("ignores a blank override", () => {
    expect(
      resolveTraceThreadId("run-1", { OPENWIKI_TRACE_THREAD_ID: "   " }),
    ).toBe("run-1");
  });
});

describe("resolvePageConcurrency", () => {
  test("defaults to one sequential worker", () => {
    expect(resolvePageConcurrency({})).toBe(DEFAULT_PAGE_CONCURRENCY);
    expect(DEFAULT_PAGE_CONCURRENCY).toBe(1);
  });

  test("accepts integers up to the cap and trims whitespace", () => {
    expect(resolvePageConcurrency({ OPENWIKI_PAGE_CONCURRENCY: "1" })).toBe(1);
    expect(resolvePageConcurrency({ OPENWIKI_PAGE_CONCURRENCY: " 4 " })).toBe(
      4,
    );
    expect(
      resolvePageConcurrency({
        OPENWIKI_PAGE_CONCURRENCY: String(MAX_PAGE_CONCURRENCY),
      }),
    ).toBe(MAX_PAGE_CONCURRENCY);
  });

  test("rejects values outside 1 to the cap", () => {
    for (const value of [
      "",
      "   ",
      "0",
      "-1",
      "1.5",
      "abc",
      "1e1",
      String(MAX_PAGE_CONCURRENCY + 1),
    ]) {
      expect(() =>
        resolvePageConcurrency({ OPENWIKI_PAGE_CONCURRENCY: value }),
      ).toThrow(
        `Invalid OPENWIKI_PAGE_CONCURRENCY. Expected an integer from 1 to ${MAX_PAGE_CONCURRENCY}.`,
      );
    }
  });
});

describe("resolveProviderRetryAttempts", () => {
  test("raises the default for concurrent page workers unless overridden", () => {
    expect(resolveProviderRetryAttempts({}, { pageConcurrency: 1 })).toBe(
      DEFAULT_PROVIDER_RETRY_ATTEMPTS,
    );
    expect(resolveProviderRetryAttempts({}, { pageConcurrency: 2 })).toBe(
      PARALLEL_PROVIDER_RETRY_ATTEMPTS,
    );
    expect(PARALLEL_PROVIDER_RETRY_ATTEMPTS).toBeGreaterThan(
      DEFAULT_PROVIDER_RETRY_ATTEMPTS,
    );
    expect(
      resolveProviderRetryAttempts(
        { OPENWIKI_PROVIDER_RETRY_ATTEMPTS: "2" },
        { pageConcurrency: 4 },
      ),
    ).toBe(2);
  });

  test("accepts positive integer retry counts", () => {
    expect(
      resolveProviderRetryAttempts({
        OPENWIKI_PROVIDER_RETRY_ATTEMPTS: " 3 ",
      }),
    ).toBe(3);
  });

  test("rejects invalid retry counts", () => {
    for (const value of ["", "   ", "0", "-1", "1.5", "abc", "1e2"]) {
      expect(() =>
        resolveProviderRetryAttempts({
          OPENWIKI_PROVIDER_RETRY_ATTEMPTS: value,
        }),
      ).toThrow(/OPENWIKI_PROVIDER_RETRY_ATTEMPTS/u);
    }
  });
});

describe("resolveMaxOutputTokens", () => {
  test("uses no explicit limit when no override is set", () => {
    expect(resolveMaxOutputTokens({})).toBeUndefined();
  });

  test("accepts positive integer output token limits", () => {
    expect(
      resolveMaxOutputTokens({
        OPENWIKI_MAX_OUTPUT_TOKENS: " 8192 ",
      }),
    ).toBe(8192);
  });

  test("rejects invalid output token limits", () => {
    for (const value of [
      "",
      "   ",
      "0",
      "-1",
      "1.5",
      "abc",
      "1e2",
      "9007199254740992",
    ]) {
      expect(() =>
        resolveMaxOutputTokens({
          OPENWIKI_MAX_OUTPUT_TOKENS: value,
        }),
      ).toThrow(/OPENWIKI_MAX_OUTPUT_TOKENS/u);
    }
  });
});

describe("reasoning capabilities", () => {
  test("keeps the static OpenAI Responses capability", () => {
    expect(getReasoningCapability("openai", "gpt-5.6-luna")).toEqual({
      transport: "responses-reasoning",
      values: ["none", "low", "medium", "high", "xhigh", "max"],
    });
  });

  test("derives catalog capabilities as chat-completions effort", () => {
    const withReasoning = getProviderModelOptions("gemini").find(
      (m) => m.reasoning?.length,
    );
    expect(withReasoning).toBeDefined();
    expect(getReasoningCapability("gemini", withReasoning!.id)).toEqual({
      transport: "chat-completions-reasoning-effort",
      values: withReasoning!.reasoning!.filter((v) =>
        (REASONING_EFFORT_VALUES as readonly string[]).includes(v),
      ),
    });
  });

  test("leaves reasoning unset when the environment variable is absent", () => {
    expect(
      resolveReasoningConfig("openai", "gpt-5.6-luna", {}),
    ).toBeUndefined();
  });

  test("keeps OpenAI-compatible reasoning unsupported unless explicitly opted in", () => {
    expect(
      getReasoningCapability("openai-compatible", "Qwen/Qwen3.7-235B", {}),
    ).toBeUndefined();
    expect(() =>
      resolveReasoningConfig("openai-compatible", "Qwen/Qwen3.7-235B", {
        OPENWIKI_REASONING_EFFORT: "high",
      }),
    ).toThrow(/not supported/u);
  });

  test("resolves OpenAI-compatible reasoning to chat completions when opted in", () => {
    expect(
      resolveReasoningConfig("openai-compatible", "Qwen/Qwen3.7-235B", {
        OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED: "true",
        OPENWIKI_REASONING_EFFORT: " high ",
      }),
    ).toEqual({
      effort: "high",
      transport: "chat-completions-reasoning-effort",
    });
  });

  test("resolves OpenAI-compatible reasoning to Responses when both opt-ins are set", () => {
    expect(
      resolveReasoningConfig("openai-compatible", "Qwen/Qwen3.7-235B", {
        OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED: "true",
        OPENWIKI_OPENAI_COMPATIBLE_USE_RESPONSES_API: "true",
        OPENWIKI_REASONING_EFFORT: "max",
      }),
    ).toEqual({ effort: "max", transport: "responses-reasoning" });
  });

  test("rejects invalid or unsupported reasoning effort settings before a request", () => {
    expect(() =>
      resolveReasoningConfig("openai", "gpt-5.6-luna", {
        OPENWIKI_REASONING_EFFORT: "fast",
      }),
    ).toThrow(/Invalid OPENWIKI_REASONING_EFFORT/u);
    expect(() =>
      resolveReasoningConfig("nvidia", "openai/gpt-oss-120b", {
        OPENWIKI_REASONING_EFFORT: "high",
      }),
    ).toThrow(/not supported/u);
  });
});

describe("resolveOpenRouterProviderOnly", () => {
  test("returns undefined when no provider pin is configured", () => {
    expect(resolveOpenRouterProviderOnly({})).toBeUndefined();
    expect(
      resolveOpenRouterProviderOnly({
        OPENWIKI_OPENROUTER_PROVIDER_ONLY: "   ",
      }),
    ).toBeUndefined();
  });

  test("normalizes a comma-separated provider allowlist", () => {
    expect(
      resolveOpenRouterProviderOnly({
        OPENWIKI_OPENROUTER_PROVIDER_ONLY: "Novita, Fireworks,, Together",
      }),
    ).toEqual(["Novita", "Fireworks", "Together"]);
  });
});

describe("resolveOpenRouterMaxTokens", () => {
  test("returns undefined when no cap is configured", () => {
    expect(resolveOpenRouterMaxTokens({})).toBeUndefined();
  });

  test("parses a positive integer cap", () => {
    expect(
      resolveOpenRouterMaxTokens({ OPENWIKI_OPENROUTER_MAX_TOKENS: " 512 " }),
    ).toBe(512);
  });

  test("rejects zero, negative, fractional, and non-numeric values", () => {
    for (const value of ["0", "-1", "1.5", "abc", "", "  ", "1e3", "0x10"]) {
      expect(() =>
        resolveOpenRouterMaxTokens({ OPENWIKI_OPENROUTER_MAX_TOKENS: value }),
      ).toThrow(/OPENWIKI_OPENROUTER_MAX_TOKENS/u);
    }
  });
});

describe("resolveConfiguredMaxOutputTokens", () => {
  test("returns undefined when no provider-neutral limit is configured", () => {
    expect(resolveConfiguredMaxOutputTokens("anthropic", {})).toBeUndefined();
  });

  test("parses one provider-neutral limit for any selected provider", () => {
    const env = { OPENWIKI_MAX_OUTPUT_TOKENS: " 16384 " };
    expect(resolveConfiguredMaxOutputTokens("anthropic", env)).toBe(16_384);
    expect(resolveConfiguredMaxOutputTokens("gemini", env)).toBe(16_384);
    expect(resolveConfiguredMaxOutputTokens("openai", env)).toBe(16_384);
  });

  test("preserves the OpenRouter-specific override precedence", () => {
    expect(
      resolveConfiguredMaxOutputTokens("openrouter", {
        OPENWIKI_MAX_OUTPUT_TOKENS: "16384",
        OPENWIKI_OPENROUTER_MAX_TOKENS: "8192",
      }),
    ).toBe(8192);
  });

  test("rejects invalid provider-neutral limits", () => {
    for (const value of ["0", "-1", "1.5", "abc", "", "1e3"]) {
      expect(() =>
        resolveConfiguredMaxOutputTokens("openai", {
          OPENWIKI_MAX_OUTPUT_TOKENS: value,
        }),
      ).toThrow(/OPENWIKI_MAX_OUTPUT_TOKENS/u);
    }
  });
});

describe("resolveOpenAiCompatible opt-ins", () => {
  test("responses API defaults off and requires explicit true", () => {
    expect(resolveOpenAiCompatibleUseResponsesApi({})).toBe(false);
    expect(
      resolveOpenAiCompatibleUseResponsesApi({
        OPENWIKI_OPENAI_COMPATIBLE_USE_RESPONSES_API: " TRUE ",
      }),
    ).toBe(true);
    expect(
      resolveOpenAiCompatibleUseResponsesApi({
        OPENWIKI_OPENAI_COMPATIBLE_USE_RESPONSES_API: "false",
      }),
    ).toBe(false);
  });

  test("reasoning-effort support requires explicit true", () => {
    expect(resolveOpenAiCompatibleReasoningEffortSupported({})).toBe(false);
    expect(
      resolveOpenAiCompatibleReasoningEffortSupported({
        OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED: "yes",
      }),
    ).toBe(false);
    expect(
      resolveOpenAiCompatibleReasoningEffortSupported({
        OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED: "true",
      }),
    ).toBe(true);
  });

  test("streaming requires explicit true", () => {
    expect(resolveOpenAiCompatibleStreaming({})).toBe(false);
    expect(
      resolveOpenAiCompatibleStreaming({
        OPENWIKI_OPENAI_COMPATIBLE_STREAMING: " TRUE ",
      }),
    ).toBe(true);
  });
});

describe("providerUsesStreaming", () => {
  test("stays off for openai-compatible without the opt-in", () => {
    delete process.env.OPENWIKI_OPENAI_COMPATIBLE_STREAMING;
    expect(providerUsesStreaming("openai-compatible")).toBe(false);
  });

  test("forces streaming for openai-compatible when opted in", () => {
    process.env.OPENWIKI_OPENAI_COMPATIBLE_STREAMING = "true";
    try {
      expect(providerUsesStreaming("openai-compatible")).toBe(true);
    } finally {
      delete process.env.OPENWIKI_OPENAI_COMPATIBLE_STREAMING;
    }
  });

  test("never applies to other catalog providers", () => {
    process.env.OPENWIKI_OPENAI_COMPATIBLE_STREAMING = "true";
    try {
      for (const provider of ["openai", "deepseek", "mistral", "nvidia"]) {
        expect(providerUsesStreaming(provider)).toBe(false);
      }
    } finally {
      delete process.env.OPENWIKI_OPENAI_COMPATIBLE_STREAMING;
    }
  });
});

describe("isValidBaseUrl / isValidProviderBaseUrl", () => {
  test("accepts http and https URLs", () => {
    expect(isValidBaseUrl("https://api.example.com/v1")).toBe(true);
    expect(isValidBaseUrl("http://localhost:8080")).toBe(true);
  });

  test("rejects blank, non-URL, and non-http(s) schemes", () => {
    expect(isValidBaseUrl("")).toBe(false);
    expect(isValidBaseUrl("   ")).toBe(false);
    expect(isValidBaseUrl("not a url")).toBe(false);
    expect(isValidBaseUrl("ftp://example.com")).toBe(false);
  });

  test("rejects OpenAI-compatible chat completions endpoint URLs", () => {
    expect(
      isValidProviderBaseUrl(
        "openai-compatible",
        "https://gateway.example.com/v1/chat/completions",
      ),
    ).toBe(false);
    expect(
      getProviderBaseUrlWarnings(
        "openai-compatible",
        "https://gateway.example.com/v1/chat/completions/",
      ),
    ).toContain("use API root URL, not /chat/completions endpoint");
  });

  test("keeps generic http URL validation for other provider base URLs", () => {
    expect(isValidProviderBaseUrl("anthropic", "not a url")).toBe(false);
    expect(
      getProviderBaseUrlWarnings("anthropic", "https://proxy.example.com"),
    ).toEqual([]);
  });
});

describe("getProviderModelOptions / getDefaultModelId", () => {
  test("OpenAI keeps the curated head order", () => {
    expect(
      getProviderModelOptions("openai")
        .slice(0, 3)
        .map((m) => m.id),
    ).toEqual(["gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.6-sol"]);
    expect(DEFAULT_MODEL_ID).toBe("gpt-5.6-terra");
  });

  test("every catalog provider with presets has a default model", () => {
    for (const id of SELECTABLE_OPENWIKI_PROVIDERS) {
      const options = getProviderModelOptions(id);
      if (options.length) {
        expect(getDefaultModelId(id)).toBe(options[0].id);
      }
    }
    expect(getDefaultModelId(DEFAULT_PROVIDER)).toBe(DEFAULT_MODEL_ID);
  });

  test("openai-compatible has no presets and falls back to the global default", () => {
    expect(getDefaultModelId("openai-compatible")).toBe(DEFAULT_MODEL_ID);
  });
});

describe("providerRequiresApiKey / getMissingProviderEnvKey", () => {
  test("key-based providers require their catalog env key", () => {
    expect(providerRequiresApiKey("anthropic")).toBe(true);
    expect(getProviderApiKeyEnvKey("anthropic")).toBe("ANTHROPIC_API_KEY");
    expect(getMissingProviderEnvKey("anthropic", {})).toBe("ANTHROPIC_API_KEY");
    expect(
      getMissingProviderEnvKey("anthropic", { ANTHROPIC_API_KEY: "k" }),
    ).toBeNull();
  });

  test("openai-compatible reports its key and base URL requirements", () => {
    expect(getMissingProviderEnvKey("openai-compatible", {})).toBe(
      "OPENAI_COMPATIBLE_API_KEY",
    );
  });

  test("credential hints are gone with the removed auth modes", () => {
    expect(getProviderCredentialHint("openai-compatible")).toBeNull();
  });
});

describe("getProvidersForKnownModelId / isModelIdForOtherProvider", () => {
  test("flags a model that belongs to a different catalog provider", () => {
    const anthropicModel = getDefaultModelId("anthropic");
    expect(isModelIdForOtherProvider(anthropicModel, "openai")).toBe(true);
    expect(isModelIdForOtherProvider(anthropicModel, "anthropic")).toBe(false);
  });

  test("uses exact matching, so namespaced overlaps do not false-match", () => {
    const namespaced = getProviderModelOptions("openrouter").find((m) =>
      m.id.startsWith("anthropic/"),
    );
    expect(namespaced).toBeDefined();
    expect(getProvidersForKnownModelId(namespaced!.id, "openai")).toContain(
      "openrouter",
    );
    const owners = getProvidersForKnownModelId(namespaced!.id, "openrouter");
    expect(owners).not.toContain("openrouter");
    expect(owners).not.toContain("anthropic");
  });

  test("does not flag custom / unknown model ids", () => {
    expect(
      isModelIdForOtherProvider("my-gateway-model", "openai-compatible"),
    ).toBe(false);
    expect(
      getProvidersForKnownModelId("my-gateway-model", "openai-compatible"),
    ).toEqual([]);
  });

  test("trims whitespace before comparing", () => {
    const anthropicModel = getDefaultModelId("anthropic");
    expect(isModelIdForOtherProvider(`  ${anthropicModel}  `, "openai")).toBe(
      true,
    );
  });
});
