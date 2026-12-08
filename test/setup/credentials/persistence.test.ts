import { describe, expect, test } from "vitest";

import { buildCredentialEnvUpdates } from "../../../src/setup/credentials/persistence.ts";
import type { CompleteSetupOptions } from "../../../src/setup/credentials/types.ts";

/**
 * A `CompleteSetupOptions` with every collectible field defaulted to "not
 * collected" (null). Each test overrides only the fields it exercises, so an
 * assertion about one provider setting is not entangled with the others.
 */
function makeOptions(
  overrides: Partial<CompleteSetupOptions> = {},
): CompleteSetupOptions {
  return {
    nextApiKey: null,
    nextBaseUrl: null,
    nextLangSmithKey: null,
    nextModelId: null,
    nextProvider: "anthropic",
    runMode: "code",
    ...overrides,
  };
}

/** A fabricated environment so tests never read the real `~/.openwiki/.env`. */
function makeEnv(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return { ...overrides };
}

describe("buildCredentialEnvUpdates", () => {
  test("writes the provider only when it differs from the current env", () => {
    const changed = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "anthropic" }),
      makeEnv({ OPENWIKI_PROVIDER: "openai" }),
    );
    expect(changed.OPENWIKI_PROVIDER).toBe("anthropic");

    const unchanged = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "anthropic" }),
      makeEnv({ OPENWIKI_PROVIDER: "anthropic" }),
    );
    expect(unchanged).not.toHaveProperty("OPENWIKI_PROVIDER");
  });

  test("maps the api key onto the selected provider's env key", () => {
    const anthropic = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "anthropic", nextApiKey: "sk-ant-123" }),
      makeEnv({ OPENWIKI_PROVIDER: "anthropic" }),
    );
    expect(anthropic.ANTHROPIC_API_KEY).toBe("sk-ant-123");
    expect(anthropic).not.toHaveProperty("OPENAI_API_KEY");

    const openai = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "openai", nextApiKey: "sk-oai-456" }),
      makeEnv({ OPENWIKI_PROVIDER: "openai" }),
    );
    expect(openai.OPENAI_API_KEY).toBe("sk-oai-456");
    expect(openai).not.toHaveProperty("ANTHROPIC_API_KEY");
  });

  test("persists a custom gateway's key, base url, and free-text model together", () => {
    const updates = buildCredentialEnvUpdates(
      makeOptions({
        nextProvider: "openai-compatible",
        nextApiKey: "gateway-key",
        nextBaseUrl: "https://gateway.example/openai/v1",
        nextModelId: "gateway-model",
      }),
      makeEnv({ OPENWIKI_PROVIDER: "openai-compatible" }),
    );

    expect(updates).toEqual({
      OPENAI_COMPATIBLE_API_KEY: "gateway-key",
      OPENAI_COMPATIBLE_BASE_URL: "https://gateway.example/openai/v1",
      OPENWIKI_MODEL_ID: "gateway-model",
    });
  });

  test("leaves the gateway key untouched when none was collected", () => {
    const updates = buildCredentialEnvUpdates(
      makeOptions({
        nextProvider: "openai-compatible",
        nextBaseUrl: "https://gateway.example/openai/v1",
      }),
      makeEnv({
        OPENWIKI_PROVIDER: "openai-compatible",
        OPENAI_COMPATIBLE_API_KEY: "already-saved",
      }),
    );

    expect(updates.OPENAI_COMPATIBLE_BASE_URL).toBe(
      "https://gateway.example/openai/v1",
    );
    expect(updates).not.toHaveProperty("OPENAI_COMPATIBLE_API_KEY");
  });

  test("maps a catalog provider's key and base url onto its own env keys", () => {
    const deepseek = buildCredentialEnvUpdates(
      makeOptions({
        nextProvider: "deepseek",
        nextApiKey: "ds-key",
        nextBaseUrl: "https://mirror.example/v1",
      }),
      makeEnv({ OPENWIKI_PROVIDER: "deepseek" }),
    );
    expect(deepseek.DEEPSEEK_API_KEY).toBe("ds-key");
    expect(deepseek.DEEPSEEK_BASE_URL).toBe("https://mirror.example/v1");
    expect(deepseek).not.toHaveProperty("OPENAI_API_KEY");

    // zhipuai's key and base-url env names are deliberately asymmetric.
    const zhipuai = buildCredentialEnvUpdates(
      makeOptions({
        nextProvider: "zhipuai",
        nextApiKey: "zhipu-key",
        nextBaseUrl: "https://open.bigmodel.cn/api/paas/v4",
      }),
      makeEnv({ OPENWIKI_PROVIDER: "zhipuai" }),
    );
    expect(zhipuai.ZHIPU_API_KEY).toBe("zhipu-key");
    expect(zhipuai.ZHIPUAI_BASE_URL).toBe(
      "https://open.bigmodel.cn/api/paas/v4",
    );
    expect(zhipuai).not.toHaveProperty("DEEPSEEK_API_KEY");
  });

  test("writes the model id when one was collected", () => {
    const updates = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "anthropic", nextModelId: "claude-x" }),
      makeEnv({ OPENWIKI_PROVIDER: "anthropic" }),
    );
    expect(updates.OPENWIKI_MODEL_ID).toBe("claude-x");
  });

  test("writes or clears an explicitly selected reasoning effort", () => {
    const selected = buildCredentialEnvUpdates(
      makeOptions({
        nextProvider: "openai",
        nextReasoningEffort: "max",
      }),
      makeEnv({ OPENWIKI_PROVIDER: "openai" }),
    );
    expect(selected.OPENWIKI_REASONING_EFFORT).toBe("max");

    const providerDefault = buildCredentialEnvUpdates(
      makeOptions({
        nextProvider: "openai",
        nextReasoningEffort: "",
      }),
      makeEnv({ OPENWIKI_PROVIDER: "openai" }),
    );
    expect(providerDefault.OPENWIKI_REASONING_EFFORT).toBe("");
  });

  test("turns tracing on and pins the project for a non-empty langsmith key", () => {
    const updates = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "anthropic", nextLangSmithKey: "ls-key" }),
      makeEnv({ OPENWIKI_PROVIDER: "anthropic" }),
    );
    expect(updates.LANGSMITH_API_KEY).toBe("ls-key");
    expect(updates.LANGCHAIN_PROJECT).toBe("openwiki");
    expect(updates.LANGCHAIN_TRACING_V2).toBe("true");
  });

  test("treats a blank langsmith key as an explicit tracing off switch", () => {
    const updates = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "anthropic", nextLangSmithKey: "" }),
      makeEnv({ OPENWIKI_PROVIDER: "anthropic" }),
    );
    expect(updates.LANGSMITH_API_KEY).toBe("");
    expect(updates.LANGCHAIN_TRACING_V2).toBe("false");
    expect(updates).not.toHaveProperty("LANGCHAIN_PROJECT");
  });

  test("writes no credential key for the keyless local provider", () => {
    // lmstudio's credential step is null, so the wizard never collects a key
    // for it; only the model choice reaches the update map.
    const updates = buildCredentialEnvUpdates(
      makeOptions({
        nextProvider: "lmstudio",
        nextModelId: "openai/gpt-oss-20b",
      }),
      makeEnv({ OPENWIKI_PROVIDER: "lmstudio" }),
    );
    expect(updates).toEqual({ OPENWIKI_MODEL_ID: "openai/gpt-oss-20b" });
    expect(updates).not.toHaveProperty("LMSTUDIO_API_KEY");
  });

  test("omits every setting the wizard did not collect", () => {
    const updates = buildCredentialEnvUpdates(
      makeOptions({ nextProvider: "anthropic" }),
      makeEnv({ OPENWIKI_PROVIDER: "anthropic" }),
    );
    expect(updates).toEqual({});
  });
});
