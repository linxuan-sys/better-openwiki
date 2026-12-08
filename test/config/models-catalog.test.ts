import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import {
  SELECTABLE_OPENWIKI_PROVIDERS,
  getProviderConfig,
  isValidModelId,
} from "../../src/config/constants.ts";

type CatalogModel = {
  id: string;
  label: string;
  reasoning?: string[];
};
type CatalogProvider = {
  id: string;
  label: string;
  apiKeyEnvKey?: string;
  baseURL?: string;
  baseUrlEnvKey?: string;
  requiresBaseUrl?: boolean;
  requiresApiKey?: boolean;
  compatibleGateway?: boolean;
  responsesApi?: boolean;
  models: CatalogModel[];
};

const catalogPath = fileURLToPath(
  new URL("../../src/config/models-catalog.json", import.meta.url),
);
const raw = readFileSync(catalogPath, "utf8");
const catalog = JSON.parse(raw) as { providers: CatalogProvider[] };

const ASCII = /^[\x20-\x7e]*$/u;

describe("vendored models-catalog.json", () => {
  test("is the same set the runtime registry exposes", () => {
    expect(catalog.providers.map((p) => p.id)).toEqual(
      SELECTABLE_OPENWIKI_PROVIDERS,
    );
  });

  test("stays small enough to ship inside the package", () => {
    expect(raw.length).toBeLessThan(1_500_000);
  });

  test("every id and label is ASCII (English-only UI)", () => {
    for (const provider of catalog.providers) {
      expect(ASCII.test(provider.id)).toBe(true);
      expect(ASCII.test(provider.label)).toBe(true);
      for (const model of provider.models) {
        expect(ASCII.test(model.id)).toBe(true);
        expect(ASCII.test(model.label)).toBe(true);
      }
    }
  });

  test("every preset model id is a valid model id", () => {
    for (const provider of catalog.providers) {
      for (const model of provider.models) {
        expect(isValidModelId(model.id)).toBe(true);
      }
    }
  });

  test("every preset with a baseURL also exposes a base-URL override env", () => {
    for (const provider of catalog.providers) {
      if (provider.baseURL || provider.requiresBaseUrl) {
        expect(provider.baseUrlEnvKey).toMatch(/_BASE_URL$/u);
      }
    }
  });

  test("keyless and baseURL-required presets are flagged", () => {
    expect(getProviderConfig("lmstudio")?.requiresApiKey).toBe(false);
    expect(getProviderConfig("azure")?.requiresBaseUrl).toBe(true);
    expect(getProviderConfig("openai-compatible")?.requiresBaseUrl).toBe(true);
  });

  test("Chinese providers sort ahead of the long tail", () => {
    const index = (id: string) => SELECTABLE_OPENWIKI_PROVIDERS.indexOf(id);
    expect(index("deepseek")).toBeLessThan(index("groq"));
    expect(index("zhipuai")).toBeLessThan(index("groq"));
    expect(index("openai-compatible")).toBeGreaterThan(-1);
  });

  test("reasoning advertisements are non-empty string lists", () => {
    for (const provider of catalog.providers) {
      for (const model of provider.models) {
        if (model.reasoning) {
          expect(model.reasoning.length).toBeGreaterThan(0);
          for (const value of model.reasoning) {
            expect(typeof value).toBe("string");
            expect(value.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});
