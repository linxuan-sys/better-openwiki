import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { ChatOpenAI } from "@langchain/openai";
import { createModel } from "../../src/agent/index.ts";
import {
  getProviderModelOptions,
  resolveProviderBaseUrl,
} from "../../src/config/constants.ts";

// Constructing a LangChain chat model makes no network calls (clients resolve
// lazily on first request), so these assert the single OpenAI-wire engine's
// per-preset configuration without needing real credentials.

const ENV_KEYS = [
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "GEMINI_API_KEY",
  "OPENROUTER_API_KEY",
  "DEEPSEEK_API_KEY",
  "DEEPSEEK_BASE_URL",
  "OPENAI_BASE_URL",
  "ANTHROPIC_BASE_URL",
  "GEMINI_BASE_URL",
  "OPENROUTER_BASE_URL",
  "ZHIPUAI_BASE_URL",
  "MISTRAL_API_KEY",
  "OPENAI_CUSTOM_HEADERS",
  "OPENAI_COMPATIBLE_API_KEY",
  "OPENAI_COMPATIBLE_BASE_URL",
  "OPENWIKI_MAX_OUTPUT_TOKENS",
  "OPENWIKI_OPENROUTER_MAX_TOKENS",
  "OPENWIKI_OPENROUTER_PROVIDER_ONLY",
  "OPENWIKI_REASONING_EFFORT",
  "OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED",
  "OPENWIKI_OPENAI_COMPATIBLE_USE_RESPONSES_API",
  "OPENWIKI_OPENAI_COMPATIBLE_STREAMING",
] as const;

let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = {};
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  process.env.OPENAI_API_KEY = "test-key";
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.GEMINI_API_KEY = "test-key";
  process.env.OPENROUTER_API_KEY = "test-key";
  process.env.DEEPSEEK_API_KEY = "test-key";
  process.env.MISTRAL_API_KEY = "test-key";
  process.env.OPENAI_COMPATIBLE_API_KEY = "test-key";
  process.env.OPENAI_COMPATIBLE_BASE_URL = "https://gateway.example.com/v1";
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = saved[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

type ClientConfig = {
  apiKey?: unknown;
  baseURL?: string;
  defaultHeaders?: Record<string, string>;
  fetch?: unknown;
};

function clientConfig(model: ChatOpenAI): ClientConfig {
  return (
    (model as unknown as { clientConfig?: ClientConfig }).clientConfig ?? {}
  );
}

function params(model: ChatOpenAI): Record<string, unknown> {
  return model.invocationParams({});
}

describe("createModel: one OpenAI-wire engine", () => {
  test("every preset constructs ChatOpenAI", () => {
    for (const provider of [
      "openai",
      "anthropic",
      "gemini",
      "openrouter",
      "deepseek",
      "zhipuai",
      "openai-compatible",
    ]) {
      const model = createModel(provider, "some-model-id", 0);
      expect(model).toBeInstanceOf(ChatOpenAI);
      expect(model.model).toBe("some-model-id");
    }
  });

  test("first-party OpenAI keeps the Responses API and strict tool calling", () => {
    const model = createModel("openai", "gpt-5.6-luna", 0);
    expect(model.useResponsesApi).toBe(true);
    expect(model.supportsStrictToolCalling).toBe(true);
    expect(clientConfig(model).fetch).toBeUndefined();
  });

  test("catalog gateways use the normalizer, non-strict tools and no stream usage", () => {
    for (const provider of ["anthropic", "gemini", "deepseek", "zhipuai"]) {
      const model = createModel(provider, "some-model-id", 0);
      expect(model.supportsStrictToolCalling).toBe(false);
      expect(model.streamUsage).toBe(false);
      expect(typeof clientConfig(model).fetch).toBe("function");
      expect(clientConfig(model).baseURL).toBe(
        resolveProviderBaseUrl(provider, {}),
      );
    }
  });

  test("a base-URL env override reaches the client", () => {
    process.env.DEEPSEEK_BASE_URL = "https://proxy.example.com/deepseek";
    const model = createModel("deepseek", "deepseek-v4-pro", 0);
    expect(clientConfig(model).baseURL).toBe(
      "https://proxy.example.com/deepseek",
    );
  });

  test("keyless local presets still satisfy the constructor's key check", () => {
    const model = createModel("lmstudio", "openai/gpt-oss-20b", 0);
    expect(clientConfig(model).apiKey).toBe("local");
    expect(clientConfig(model).baseURL).toBe("http://127.0.0.1:1234/v1");
  });
});

describe("createModel: OpenRouter routing", () => {
  test("sends the attribution headers", () => {
    const model = createModel("openrouter", "z-ai/glm-5.2", 0);
    const headers = clientConfig(model).defaultHeaders ?? {};
    expect(headers["X-Title"]).toBe("OpenWiki");
    expect(headers["HTTP-Referer"]).toContain("openwiki");
  });

  test("pins upstreams only when configured", () => {
    expect(
      params(createModel("openrouter", "z-ai/glm-5.2", 0)).provider,
    ).toBeUndefined();
    process.env.OPENWIKI_OPENROUTER_PROVIDER_ONLY = "Novita, Fireworks";
    expect(
      params(createModel("openrouter", "z-ai/glm-5.2", 0)).provider,
    ).toEqual({ only: ["Novita", "Fireworks"] });
  });
});

describe("createModel: output-token limits", () => {
  test("honors the explicit argument", () => {
    expect(createModel("openai", "gpt-5.6-luna", 0, 4096).maxTokens).toBe(4096);
  });

  test("falls back to the provider-neutral env limit", () => {
    process.env.OPENWIKI_MAX_OUTPUT_TOKENS = "8192";
    expect(createModel("deepseek", "deepseek-v4-pro", 0).maxTokens).toBe(8192);
  });

  test("keeps the OpenRouter-specific cap precedence", () => {
    process.env.OPENWIKI_MAX_OUTPUT_TOKENS = "16384";
    process.env.OPENWIKI_OPENROUTER_MAX_TOKENS = "8192";
    expect(createModel("openrouter", "z-ai/glm-5.2", 0).maxTokens).toBe(8192);
  });

  test("sends no limit when nothing is configured", () => {
    expect(createModel("openai", "gpt-5.6-luna", 0).maxTokens).toBeUndefined();
  });
});

describe("createModel: reasoning transports", () => {
  test("OpenAI GPT-5.6 uses the Responses reasoning field", () => {
    process.env.OPENWIKI_REASONING_EFFORT = "high";
    const model = createModel("openai", "gpt-5.6-luna", 0);
    expect(model.reasoning).toEqual({ effort: "high" });
    expect(params(model).reasoning).toEqual({ effort: "high" });
  });

  test("catalog presets send chat-completions reasoning_effort", () => {
    const withReasoning = getProviderModelOptions("gemini").find(
      (m) => m.reasoning?.length,
    )!;
    process.env.OPENWIKI_REASONING_EFFORT = "medium";
    const model = createModel("gemini", withReasoning.id, 0);
    expect(params(model).reasoning_effort).toBe("medium");
  });

  test("openai-compatible requires both opt-ins for Responses reasoning", () => {
    process.env.OPENWIKI_REASONING_EFFORT = "max";
    process.env.OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED = "true";
    expect(
      params(createModel("openai-compatible", "custom-model", 0))
        .reasoning_effort,
    ).toBe("max");
    process.env.OPENWIKI_OPENAI_COMPATIBLE_USE_RESPONSES_API = "true";
    expect(
      createModel("openai-compatible", "custom-model", 0).reasoning,
    ).toEqual({ effort: "max" });
  });

  test("rejects unsupported effort before any request", () => {
    process.env.OPENWIKI_REASONING_EFFORT = "high";
    expect(() => createModel("openai-compatible", "custom-model", 0)).toThrow(
      /not supported/u,
    );
  });
});

describe("createModel: streaming and guards", () => {
  test("streaming stays off for gateways unless opted in", () => {
    expect(
      createModel("openai-compatible", "custom-model", 0).streaming,
    ).not.toBe(true);
    process.env.OPENWIKI_OPENAI_COMPATIBLE_STREAMING = "true";
    expect(createModel("openai-compatible", "custom-model", 0).streaming).toBe(
      true,
    );
  });

  test("the legacy stream idle-timeout argument is ignored", () => {
    expect(() =>
      createModel("openai", "gpt-5.6-luna", 0, undefined, 300_000),
    ).not.toThrow();
  });

  test("Mistral requires its key and rejects custom OpenAI headers", () => {
    delete process.env.MISTRAL_API_KEY;
    expect(() => createModel("mistral", "mistral-large-latest", 0)).toThrow(
      /MISTRAL_API_KEY is required/u,
    );
    process.env.MISTRAL_API_KEY = "test-key";
    process.env.OPENAI_CUSTOM_HEADERS = "X-Test: 1";
    expect(() => createModel("mistral", "mistral-large-latest", 0)).toThrow(
      /Remove OPENAI_CUSTOM_HEADERS/u,
    );
  });
});
