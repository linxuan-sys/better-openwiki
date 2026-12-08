import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  getErrorMessage,
  isAuthError,
  isOpenRouterServerError,
  isSecretLikeKey,
  sanitizeDiagnosticText,
} from "../../src/platform/diagnostics.ts";
import { formatEnvironmentDebugValue } from "../../src/agent/index.ts";

describe("isSecretLikeKey", () => {
  // The shared predicate must be the union of every term the three former
  // implementations (cli.tsx, agent/index.ts, mcp-runtime.ts) matched, so a key
  // redacted by one path is redacted by all of them.
  test.each([
    "apiKey",
    "api_key",
    "api-key",
    "authorization",
    "Bearer",
    "access_token",
    "refresh_token",
    "client_secret",
    "password",
    "user_id",
    "Cookie",
  ])("flags secret-bearing key %s (case-insensitive)", (key) => {
    expect(isSecretLikeKey(key)).toBe(true);
    expect(isSecretLikeKey(key.toUpperCase())).toBe(true);
  });

  test.each(["email", "plan", "model", "count", "name", "url"])(
    "does not flag benign key %s",
    (key) => {
      expect(isSecretLikeKey(key)).toBe(false);
    },
  );
});

describe("sanitizeDiagnosticText", () => {
  const originalNebiusKey = process.env.NEBIUS_API_KEY;
  const originalOpenAiKey = process.env.OPENAI_API_KEY;
  const originalOpenAiCompatibleKey = process.env.OPENAI_COMPATIBLE_API_KEY;
  const originalCopilotKey = process.env.COPILOT_GITHUB_TOKEN;
  const originalNvidiaKey = process.env.NVIDIA_API_KEY;
  const originalMistralKey = process.env.MISTRAL_API_KEY;

  beforeEach(() => {
    delete process.env.NEBIUS_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_COMPATIBLE_API_KEY;
    delete process.env.COPILOT_GITHUB_TOKEN;
    delete process.env.NVIDIA_API_KEY;
    delete process.env.MISTRAL_API_KEY;
  });

  afterEach(() => {
    if (originalNebiusKey === undefined) {
      delete process.env.NEBIUS_API_KEY;
    } else {
      process.env.NEBIUS_API_KEY = originalNebiusKey;
    }

    if (originalOpenAiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = originalOpenAiKey;
    }
    if (originalOpenAiCompatibleKey === undefined) {
      delete process.env.OPENAI_COMPATIBLE_API_KEY;
    } else {
      process.env.OPENAI_COMPATIBLE_API_KEY = originalOpenAiCompatibleKey;
    }

    if (originalCopilotKey === undefined) {
      delete process.env.COPILOT_GITHUB_TOKEN;
    } else {
      process.env.COPILOT_GITHUB_TOKEN = originalCopilotKey;
    }

    if (originalNvidiaKey === undefined) {
      delete process.env.NVIDIA_API_KEY;
    } else {
      process.env.NVIDIA_API_KEY = originalNvidiaKey;
    }

    if (originalMistralKey === undefined) {
      delete process.env.MISTRAL_API_KEY;
    } else {
      process.env.MISTRAL_API_KEY = originalMistralKey;
    }
  });

  test("redacts the exact value of a secret set in the environment", () => {
    process.env.OPENAI_API_KEY = "super-secret-value-12345";

    const result = sanitizeDiagnosticText(
      "request failed with key super-secret-value-12345 attached",
    );

    expect(result).not.toContain("super-secret-value-12345");
    expect(result).toContain("[REDACTED:OPENAI_API_KEY]");
  });

  test("redacts the exact value of COPILOT_GITHUB_TOKEN when set", () => {
    process.env.COPILOT_GITHUB_TOKEN = "ghu_secret-value-67890";

    const result = sanitizeDiagnosticText(
      "request failed with key ghu_secret-value-67890 attached",
    );

    expect(result).not.toContain("ghu_secret-value-67890");
    expect(result).toContain("[REDACTED:COPILOT_GITHUB_TOKEN]");
  });

  test("redacts the Nebius API key when set in the environment", () => {
    process.env.NEBIUS_API_KEY = "nebius-secret-value-12345";

    const result = sanitizeDiagnosticText(
      "request failed with key nebius-secret-value-12345 attached",
    );

    expect(result).not.toContain("nebius-secret-value-12345");
    expect(result).toContain("[REDACTED:NEBIUS_API_KEY]");
  });

  test("redacts the exact value of NVIDIA_API_KEY when set", () => {
    process.env.NVIDIA_API_KEY = "nvapi-secret-value-67890";

    const result = sanitizeDiagnosticText(
      "request failed with key nvapi-secret-value-67890 attached",
    );

    expect(result).not.toContain("nvapi-secret-value-67890");
    expect(result).toContain("[REDACTED:NVIDIA_API_KEY]");
  });

  test("redacts the exact value of MISTRAL_API_KEY when set", () => {
    process.env.MISTRAL_API_KEY = "mistral-secret-value-24680";

    const result = sanitizeDiagnosticText(
      "request failed with key mistral-secret-value-24680 attached",
    );

    expect(result).not.toContain("mistral-secret-value-24680");
    expect(result).toContain("[REDACTED:MISTRAL_API_KEY]");
  });

  test("redacts OpenAI-style sk- tokens", () => {
    const result = sanitizeDiagnosticText("token sk-abcDEF123_456 rejected");

    expect(result).not.toContain("sk-abcDEF123_456");
    expect(result).toContain("[REDACTED:API_KEY]");
  });

  test("redacts OpenRouter sk-or-v1- tokens with the OpenRouter label", () => {
    const result = sanitizeDiagnosticText("using sk-or-v1-deadbeef00 now");

    expect(result).not.toContain("sk-or-v1-deadbeef00");
    expect(result).toContain("[REDACTED:OPENROUTER_API_KEY]");
  });

  test("redacts Bearer tokens", () => {
    const result = sanitizeDiagnosticText(
      "Authorization: Bearer eyJhbGciOi.J9.abc-123",
    );

    expect(result).not.toContain("eyJhbGciOi.J9.abc-123");
    expect(result).toContain("Bearer [REDACTED]");
  });

  test("redacts LangSmith ls_/lsv_ keys", () => {
    const result = sanitizeDiagnosticText("langsmith lsv_1234abcd tracing");

    expect(result).not.toContain("lsv_1234abcd");
    expect(result).toContain("[REDACTED:LANGSMITH_API_KEY]");
  });

  test('redacts "Incorrect API key provided: …" phrasing', () => {
    const result = sanitizeDiagnosticText(
      "Incorrect API key provided: myLeakedKey. Check your account.",
    );

    expect(result).not.toContain("myLeakedKey");
    expect(result).toContain("[REDACTED:API_KEY]");
  });

  test("leaves non-secret text untouched", () => {
    const message = "Repository has 12 files and the wiki is already current.";

    expect(sanitizeDiagnosticText(message)).toBe(message);
  });

  test("redacts the exact value of OPENAI_COMPATIBLE_API_KEY set in the environment", () => {
    process.env.OPENAI_COMPATIBLE_API_KEY = "compatible-secret-key-99999";

    const result = sanitizeDiagnosticText(
      "request failed with key compatible-secret-key-99999 attached",
    );

    expect(result).not.toContain("compatible-secret-key-99999");
    expect(result).toContain("[REDACTED:OPENAI_COMPATIBLE_API_KEY]");
  });

  test("redacts the exact value of a catalog credential that is not named *_API_KEY", () => {
    const originalSecretKey = process.env.HF_TOKEN;
    process.env.HF_TOKEN = "aws-secret-key-abcdef123456";

    try {
      const result = sanitizeDiagnosticText(
        "request failed with key aws-secret-key-abcdef123456 attached",
      );

      expect(result).not.toContain("aws-secret-key-abcdef123456");
      expect(result).toContain("[REDACTED:HF_TOKEN]");
    } finally {
      if (originalSecretKey === undefined) {
        delete process.env.HF_TOKEN;
      } else {
        process.env.HF_TOKEN = originalSecretKey;
      }
    }
  });

  test.each([
    ["DEEPSEEK_API_KEY", "deepseek-secret-value-12345"],
    ["ZHIPU_API_KEY", "zhipu-secret-value-12345"],
    ["LMSTUDIO_API_KEY", "lmstudio-secret-value-12345"],
    ["OPENROUTER_API_KEY", "openrouter-secret-value-12345"],
    ["DATABRICKS_TOKEN", "databricks-secret-value-12345"],
  ])("redacts the exact value of %s", (envKey, secretValue) => {
    const originalValue = process.env[envKey];
    process.env[envKey] = secretValue;

    try {
      const result = sanitizeDiagnosticText(
        `provider error exposed ${secretValue}`,
      );

      expect(result).not.toContain(secretValue);
      expect(result).toContain(`[REDACTED:${envKey}]`);
    } finally {
      if (originalValue === undefined) {
        delete process.env[envKey];
      } else {
        process.env[envKey] = originalValue;
      }
    }
  });
});

describe("formatEnvironmentDebugValue", () => {
  test("previews the non-secret OpenRouter max-tokens setting", () => {
    expect(
      formatEnvironmentDebugValue("OPENWIKI_OPENROUTER_MAX_TOKENS", "8192"),
    ).toBe('set(value="8192")');
  });

  test.each([
    ["DEEPSEEK_API_KEY", "deepseek-secret-abcdef123456"],
    ["ZHIPU_API_KEY", "zhipu-secret-abcdef123456"],
    ["LMSTUDIO_API_KEY", "lmstudio-secret-abcdef123456"],
    ["OPENROUTER_API_KEY", "openrouter-secret-abcdef123456"],
  ])("does not preview %s", (envKey, secretValue) => {
    const result = formatEnvironmentDebugValue(envKey, secretValue);

    expect(result).toBe(`set(length=${secretValue.length})`);
    expect(result).not.toContain(secretValue.slice(0, 6));
    expect(result).not.toContain(secretValue.slice(-4));
  });
});

describe("isOpenRouterServerError", () => {
  test("detects a 500 OpenRouterError object", () => {
    const error = Object.assign(new Error("boom"), {
      name: "OpenRouterError",
      status: 500,
    });

    expect(isOpenRouterServerError(error, "boom")).toBe(true);
  });

  test("detects a provider 500 from the message text", () => {
    expect(
      isOpenRouterServerError(
        new Error("OpenRouterError: 500 Internal Server Error"),
        "OpenRouterError: 500 Internal Server Error",
      ),
    ).toBe(true);
  });

  test("is false for a normal error", () => {
    expect(
      isOpenRouterServerError(new Error("bad request"), "bad request"),
    ).toBe(false);
  });
});

describe("getErrorMessage", () => {
  test("returns a friendly, actionable message for provider 500s", () => {
    const error = Object.assign(new Error("500"), {
      name: "OpenRouterError",
      status: 500,
    });

    expect(getErrorMessage(error)).toMatch(/500 Internal Server Error/u);
    expect(getErrorMessage(error)).toMatch(/\/model/u);
  });

  test("falls back to a generic message for non-Error values", () => {
    expect(getErrorMessage("just a string")).toBe("OpenWiki agent run failed.");
  });

  test("redacts secrets in the underlying error message", () => {
    expect(getErrorMessage(new Error("bad token sk-abcDEF123"))).toContain(
      "[REDACTED:API_KEY]",
    );
  });
});

describe("isAuthError", () => {
  test("recognizes AWS SDK credential-chain exhaustion by error name", () => {
    const error = Object.assign(
      new Error("Could not load credentials from any providers"),
      { name: "CredentialsProviderError" },
    );

    expect(isAuthError(error, error.message)).toBe(true);
  });

  test.each([
    "Could not load credentials from any providers",
    "The web identity token that was passed is expired or is not valid",
    "The security token included in the request is invalid",
  ])("recognizes AWS credential failure: %s", (message) => {
    expect(isAuthError(new Error(message), message)).toBe(true);
  });

  test.each([
    "InvalidIdentityTokenException",
    "ExpiredTokenException",
    "IDPRejectedClaimException",
  ])("recognizes AWS identity error name %s", (name) => {
    const error = Object.assign(new Error("AWS identity failed"), { name });

    expect(isAuthError(error, error.message)).toBe(true);
  });

  test("does not classify unrelated provider failures as authentication errors", () => {
    expect(isAuthError(new Error("model overloaded"), "model overloaded")).toBe(
      false,
    );
  });
});
