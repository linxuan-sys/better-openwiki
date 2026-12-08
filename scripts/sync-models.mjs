// Regenerate the vendored model catalog from models.dev.
//
// Maintainer-only, run once per release: `pnpm sync:models`. The generated
// src/config/models-catalog.json is committed and bundled into the published
// package; end users never fetch models.dev at runtime.
//
// models.dev is MIT licensed; the `source` field below preserves attribution.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { format } from "prettier";

export const MODELS_DEV_URL = "https://models.dev/api.json";

// Non-OpenAI-wire protocols we refuse to preset (native SDK / Anthropic wire).
const DENY_NPM = new Set([
  "@ai-sdk/amazon-bedrock",
  "@ai-sdk/anthropic",
  "@ai-sdk/google",
  "@ai-sdk/google-vertex",
  "@ai-sdk/google-vertex/anthropic",
  "watsonx-ai-provider",
  "@jerome-benoit/sap-ai-provider-v2",
  "@qvac/ai-sdk-provider",
]);

// Subscription / coding-plan bundles are not general chat presets.
const PLAN_ID = /-(coding|token|code)-plan|-go$/;

// Hand-verified OpenAI-compatible surfaces for families whose models.dev `api`
// is null or whose npm tag is a dedicated (but OpenAI-wire) SDK.
// `id` remaps legacy ids; `apiKeyEnvKey`/`baseUrlEnvKey` pin legacy env names.
const OVERRIDES = {
  openai: {
    api: "https://api.openai.com/v1",
    responsesApi: true,
    head: ["gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.6-sol"],
  },
  deepseek: { api: "https://api.deepseek.com/v1" },
  anthropic: { api: "https://api.anthropic.com/v1/" },
  google: {
    id: "gemini",
    api: "https://generativelanguage.googleapis.com/v1beta/openai/",
    apiKeyEnvKey: "GEMINI_API_KEY",
  },
  mistral: { api: "https://api.mistral.ai/v1" },
  groq: { api: "https://api.groq.com/openai/v1" },
  xai: { api: "https://api.x.ai/v1" },
  togetherai: { api: "https://api.together.xyz/v1" },
  cerebras: { api: "https://api.cerebras.ai/v1" },
  cohere: { api: "https://api.cohere.ai/compatibility/v1" },
  perplexity: { api: "https://api.perplexity.ai" },
  deepinfra: { api: "https://api.deepinfra.com/v1/openai" },
  vercel: { api: "https://ai-gateway.vercel.sh/v1" },
  openrouter: {
    api: "https://openrouter.ai/api/v1",
    defaultHeaders: { "X-Title": "OpenWiki" },
  },
  "fireworks-ai": {
    id: "fireworks",
    api: "https://api.fireworks.ai/inference/v1",
    baseUrlEnvKey: "FIREWORKS_BASE_URL",
  },
  azure: {
    requiresBaseUrl: true,
    models: [],
    apiKeyEnvKey: "AZURE_API_KEY",
    baseUrlEnvKey: "AZURE_BASE_URL",
  },
  "cloudflare-workers-ai": { apiKeyEnvKey: "CLOUDFLARE_API_KEY" },
  lmstudio: { requiresApiKey: false },
};

// English display aliases (ASCII only). Everything else falls back to the
// models.dev name when ASCII, else the id.
const LABELS = {
  zhipuai: "Z.ai",
  zai: "Z.ai (Intl)",
  "alibaba-cn": "Alibaba (China)",
  "moonshotai-cn": "Moonshot AI (China)",
  "siliconflow-cn": "SiliconFlow (China)",
  volcengine: "Volcengine Ark",
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  openrouter: "OpenRouter",
  "openai-compatible": "Custom (OpenAI-compatible)",
};

const CN = new Set([
  "deepseek",
  "alibaba",
  "alibaba-cn",
  "siliconflow",
  "siliconflow-cn",
  "moonshotai",
  "moonshotai-cn",
  "zhipuai",
  "zai",
  "volcengine",
  "tencent-tokenhub",
  "baidu",
  "qianfan",
  "xiaomi",
]);

const PRIORITY = [
  "openai",
  "anthropic",
  "gemini",
  "openrouter",
  "deepseek",
  "alibaba-cn",
  "moonshotai-cn",
  "zhipuai",
  "zai",
  "siliconflow-cn",
  "volcengine",
  "tencent-tokenhub",
  "mistral",
  "groq",
  "xai",
  "togetherai",
  "cerebras",
  "cohere",
  "perplexity",
  "deepinfra",
  "fireworks",
  "baseten",
  "nebius",
  "nvidia",
  "openai-compatible",
  "lmstudio",
];

const ascii = (s) => /^[\x20-\x7e]*$/.test(s);
const label = (id, name) => {
  const curated = LABELS[id];
  if (curated) return curated;
  return ascii(name ?? "") && name ? name : id;
};

function pickApiKeyEnv(env, pinned) {
  if (pinned) return pinned;
  const list = Array.isArray(env) ? env : [];
  return list.find((k) => /(_API_KEY|_TOKEN)$/.test(k)) ?? list[0];
}

function modelOptions(models) {
  const out = [];
  for (const m of Object.values(models ?? {})) {
    if (m.tool_call !== true) continue;
    if (m.status === "deprecated") continue;
    if (!m.modalities?.output?.includes("text")) continue;
    const effort = (m.reasoning_options ?? []).find((o) => o.type === "effort");
    const entry = { id: m.id, label: label(m.id, m.name) };
    if (effort?.values?.length) entry.reasoning = effort.values;
    out.push(entry);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** Pure transform: models.dev snapshot -> vendored catalog object. */
export function buildCatalog(snapshot, syncedAt = new Date().toISOString()) {
  const providers = [];
  for (const [rawId, p] of Object.entries(snapshot)) {
    const ov = OVERRIDES[rawId] ?? {};
    const included = !DENY_NPM.has(p.npm) || rawId in OVERRIDES;
    if (!included || PLAN_ID.test(rawId)) continue;

    const id = ov.id ?? rawId;
    let baseURL = ov.api ?? p.api ?? undefined;
    let requiresBaseUrl = ov.requiresBaseUrl ?? false;
    if (baseURL && baseURL.includes("${")) {
      baseURL = undefined;
      requiresBaseUrl = true;
    }
    if (!baseURL && !requiresBaseUrl) continue;

    const apiKeyEnvKey = pickApiKeyEnv(p.env, ov.apiKeyEnvKey);
    if (!apiKeyEnvKey && ov.requiresApiKey !== false) continue;

    let models = ov.models ?? modelOptions(p.models);
    if (ov.head?.length) {
      const headRank = new Map(ov.head.map((id, i) => [id, i]));
      models = [...models].sort(
        (a, b) => (headRank.get(a.id) ?? 999) - (headRank.get(b.id) ?? 999),
      );
    }
    if (!models.length && !requiresBaseUrl && id !== "openai-compatible")
      continue;

    const entry = {
      id,
      label: label(id, p.name),
      apiKeyEnvKey: apiKeyEnvKey ?? `${id.toUpperCase()}_API_KEY`,
      compatibleGateway: id !== "openai",
      models,
    };
    const derivedBaseUrlEnvKey = `${id.toUpperCase().replace(/-/g, "_")}_BASE_URL`;
    if (baseURL) {
      entry.baseURL = baseURL;
      entry.baseUrlEnvKey = ov.baseUrlEnvKey ?? derivedBaseUrlEnvKey;
    }
    if (requiresBaseUrl) {
      entry.requiresBaseUrl = true;
      entry.baseUrlEnvKey = ov.baseUrlEnvKey ?? derivedBaseUrlEnvKey;
    }
    if (ov.requiresApiKey === false) entry.requiresApiKey = false;
    if (ov.responsesApi) entry.responsesApi = true;
    if (ov.defaultHeaders) entry.defaultHeaders = ov.defaultHeaders;
    providers.push(entry);
  }

  // The single custom entry: baseURL + key + free-text model id.
  providers.push({
    id: "openai-compatible",
    label: LABELS["openai-compatible"],
    apiKeyEnvKey: "OPENAI_COMPATIBLE_API_KEY",
    baseUrlEnvKey: "OPENAI_COMPATIBLE_BASE_URL",
    requiresBaseUrl: true,
    compatibleGateway: true,
    models: [],
  });

  const rank = (id) => {
    if (id === "openai-compatible") return [4, 0, id];
    const i = PRIORITY.indexOf(id);
    if (i >= 0) return [0, i, id];
    if (id === "lmstudio") return [3, 0, id];
    if (CN.has(id)) return [1, 0, id];
    return [2, 0, id];
  };
  providers.sort((a, b) => {
    const ra = rank(a.id);
    const rb = rank(b.id);
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2].localeCompare(rb[2]);
  });

  const catalog = { source: MODELS_DEV_URL, syncedAt, providers };
  const json = JSON.stringify(catalog);
  if (!ascii(json)) throw new Error("catalog must be ASCII-only");
  return catalog;
}

export async function syncModels({ fetchImpl = fetch, outFile } = {}) {
  const res = await fetchImpl(MODELS_DEV_URL);
  if (!res.ok) throw new Error(`models.dev fetch failed: ${res.status}`);
  const snapshot = await res.json();
  const catalog = buildCatalog(snapshot);
  const target =
    outFile ??
    path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "../src/config/models-catalog.json",
    );
  writeFileSync(
    target,
    await format(JSON.stringify(catalog), { parser: "json" }),
  );
  return { target, providers: catalog.providers.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  syncModels()
    .then(({ target, providers }) =>
      console.log(`wrote ${providers} providers -> ${target}`),
    )
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
