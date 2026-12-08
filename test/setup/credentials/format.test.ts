import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { getProviderApiKeyEnvKey } from "../../../src/config/constants.ts";
import { openWikiEnvPath } from "../../../src/config/env.ts";
import {
  formatSecretInputDisplay,
  formatTerminalHyperlink,
  getCredentialSetupDetail,
  getOAuthAuthorizationStatusText,
  getSingleLineInputDisplayValue,
} from "../../../src/setup/credentials/format.ts";

const MANAGED_KEYS = [
  getProviderApiKeyEnvKey("openai"),
  getProviderApiKeyEnvKey("deepseek"),
  getProviderApiKeyEnvKey("zhipuai"),
  getProviderApiKeyEnvKey("lmstudio"),
  getProviderApiKeyEnvKey("openai-compatible"),
  getProviderApiKeyEnvKey("openrouter"),
].filter((key): key is string => key !== undefined);

let snapshot: Record<string, string | undefined>;

function set(key: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}

beforeEach(() => {
  snapshot = {};
  for (const key of MANAGED_KEYS) {
    snapshot[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of MANAGED_KEYS) {
    set(key, snapshot[key]);
  }
  vi.restoreAllMocks();
});

describe("formatSecretInputDisplay", () => {
  test("renders one bullet per entered character, nothing when empty", () => {
    expect(formatSecretInputDisplay("")).toBe("");
    expect(formatSecretInputDisplay("ab")).toBe("••");
  });
});

describe("formatTerminalHyperlink", () => {
  test("wraps the label in an OSC 8 hyperlink pointing at the url", () => {
    const link = formatTerminalHyperlink("https://example.com", "click");
    const esc = String.fromCharCode(27);
    const bel = String.fromCharCode(7);

    expect(link).toBe(
      `${esc}]8;;https://example.com${bel}click${esc}]8;;${bel}`,
    );
  });
});

describe("getSingleLineInputDisplayValue", () => {
  test("returns empty when there is no room to render", () => {
    expect(getSingleLineInputDisplayValue("hello", 0)).toBe("");
  });

  test("returns the value unchanged when it fits", () => {
    expect(getSingleLineInputDisplayValue("hello", 10)).toBe("hello");
  });

  test("keeps only the tail when the budget is too small for an ellipsis", () => {
    expect(getSingleLineInputDisplayValue("hello", 3)).toBe("llo");
  });

  test("ellipsizes from the left when the value overflows a larger budget", () => {
    expect(getSingleLineInputDisplayValue("abcdefgh", 5)).toBe("...gh");
  });
});

describe("getOAuthAuthorizationStatusText", () => {
  test("reports the clipboard fallback once the url is copied", () => {
    expect(
      getOAuthAuthorizationStatusText({
        authProvider: "notion",
        copiedToClipboard: true,
      }),
    ).toContain("copied to clipboard");
  });

  test("names the provider-specific auth command when not copied", () => {
    expect(
      getOAuthAuthorizationStatusText({
        authProvider: "notion",
        copiedToClipboard: false,
      }),
    ).toContain("openwiki auth notion");
  });

  test("falls back to a generic auth command without a provider", () => {
    expect(
      getOAuthAuthorizationStatusText({ copiedToClipboard: false }),
    ).toContain("openwiki auth <provider>");
  });
});

describe("getCredentialSetupDetail", () => {
  test("tells an api-key provider to save its key when none is present", () => {
    const apiKey = getProviderApiKeyEnvKey("openai");
    if (!apiKey) throw new Error("openai must define an api key env var");

    expect(getCredentialSetupDetail("openai")).toBe(
      `save ${apiKey} to ${openWikiEnvPath}`,
    );
  });

  test("reports an api-key provider satisfied once the key is in the environment", () => {
    const apiKey = getProviderApiKeyEnvKey("openai");
    if (!apiKey) throw new Error("openai must define an api key env var");

    set(apiKey, "sk-oai-456");
    expect(getCredentialSetupDetail("openai")).toBe(
      "available from environment",
    );
  });

  test("names each catalog provider's own key in the save hint", () => {
    for (const provider of ["deepseek", "zhipuai", "openrouter"] as const) {
      const apiKey = getProviderApiKeyEnvKey(provider);
      if (!apiKey) throw new Error(`${provider} must define an api key`);

      expect(getCredentialSetupDetail(provider)).toBe(
        `save ${apiKey} to ${openWikiEnvPath}`,
      );
    }
  });

  test("tells the custom gateway to save its key and reports it once set", () => {
    const apiKey = getProviderApiKeyEnvKey("openai-compatible");
    if (!apiKey) throw new Error("openai-compatible must define an api key");

    expect(getCredentialSetupDetail("openai-compatible")).toBe(
      `save ${apiKey} to ${openWikiEnvPath}`,
    );

    set(apiKey, "gateway-key");
    expect(getCredentialSetupDetail("openai-compatible")).toBe(
      "available from environment",
    );
  });

  test("reports the keyless local provider as needing no key", () => {
    // lmstudio declares requiresApiKey: false, so nothing has to be set.
    expect(getCredentialSetupDetail("lmstudio")).toBe("no API key required");
  });

  test("treats a blank key as still missing", () => {
    const apiKey = getProviderApiKeyEnvKey("deepseek");
    if (!apiKey) throw new Error("deepseek must define an api key env var");

    set(apiKey, "   ");
    expect(getCredentialSetupDetail("deepseek")).toBe(
      `save ${apiKey} to ${openWikiEnvPath}`,
    );
  });
});
