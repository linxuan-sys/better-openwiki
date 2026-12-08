import { createHash } from "node:crypto";
import {
  createRunId,
  readConnectorConfig,
  readConnectorState,
  updateStateWithRun,
  writeConnectorState,
  writeRawJson,
  writeRawText,
} from "../io.js";
import { fetchWithResilience } from "../http.js";
import { normalizeStringArray } from "../config.js";
import { loadOpenWikiEnv } from "../../config/env.js";
import {
  OPENWIKI_BILIBILI_BILI_JCT_ENV_KEY,
  OPENWIKI_BILIBILI_DEDEUSERID_ENV_KEY,
  OPENWIKI_BILIBILI_SESSDATA_ENV_KEY,
} from "../../config/constants.js";
import {
  openWikiConnectorsDisplayPath,
  openWikiEnvDisplayPath,
} from "../../config/openwiki-home.js";
import type {
  ConnectorDefinition,
  ConnectorIngestOptions,
  ConnectorIngestResult,
  ConnectorRuntime,
} from "../types.js";

type BilibiliConfig = {
  enabled?: boolean;
  includeAiSummary?: boolean;
  maxItemsPerMid?: number;
  maxItemsPerQuery?: number;
  maxPagesPerVideo?: number;
  mids?: unknown;
  queries?: unknown;
  subtitleLanguages?: unknown;
  videos?: unknown;
};

type BilibiliVideoRef = { aid?: number; bvid?: string };

type BilibiliPage = { cid: number; duration: number; part: string };

type BilibiliView = {
  aid: number;
  bvid: string;
  desc: string;
  owner: { mid: number; name: string };
  pages: BilibiliPage[];
  pubdate: number;
  title: string;
};

type BilibiliSubtitle = { lan: string; subtitle_url: string };

type BilibiliSubtitleBody = { body?: { content: string; from: number }[] };

type BilibiliConclusion = {
  model_result?: {
    outline?: { part_outline?: { content: string }[] }[];
    summary?: string;
  };
};

const API_BASE_URL = "https://api.bilibili.com";
const DEFAULT_SUBTITLE_LANGUAGES = ["zh-CN", "zh-Hans", "ai-zh", "en"];
const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
// Character permutation table used by bilibili's WBI request signing.
const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
  33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61,
  26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36,
  20, 34, 44, 52,
];

const definition: ConnectorDefinition = {
  backend: "direct-api",
  description:
    "Fetches bilibili video metadata, closed captions and AI summaries through public bilibili APIs. A SESSDATA cookie unlocks captions and summaries.",
  displayName: "Bilibili",
  id: "bilibili",
  mode: "personal",
  requiredEnv: [],
  supportsAgenticDiscovery: false,
};

export function createBilibiliConnector(): ConnectorRuntime {
  return {
    ...definition,
    ingest,
  };
}

async function ingest(
  options: ConnectorIngestOptions = {},
): Promise<ConnectorIngestResult> {
  const runId = createRunId();
  const config = {
    ...(await readConnectorConfig<BilibiliConfig>("bilibili", {
      enabled: true,
      includeAiSummary: true,
      maxItemsPerMid: 10,
      maxItemsPerQuery: 5,
      maxPagesPerVideo: 5,
      mids: [],
      queries: [],
      subtitleLanguages: DEFAULT_SUBTITLE_LANGUAGES,
      videos: [],
    })),
    ...((options.connectorConfig ?? {}) as BilibiliConfig),
  };
  const state = await readConnectorState("bilibili");
  const warnings: string[] = [];
  const rawFiles: string[] = [];
  const statePath = `${openWikiConnectorsDisplayPath}/bilibili/state.json`;

  if (!config.enabled) {
    return {
      connectorId: "bilibili",
      message: `Bilibili connector is not enabled. Set enabled=true in ${openWikiConnectorsDisplayPath}/bilibili/config.json.`,
      rawFiles,
      runId,
      statePath,
      status: "skipped",
      warnings,
    };
  }

  await loadOpenWikiEnv();
  const cookie = buildCookie();
  if (!cookie) {
    warnings.push(
      `No bilibili cookie configured; only public metadata is available. Set ${OPENWIKI_BILIBILI_SESSDATA_ENV_KEY} in ${openWikiEnvDisplayPath} to capture captions and AI summaries.`,
    );
  }
  const client = createBilibiliClient(cookie);
  const languages = normalizeStringArray(config.subtitleLanguages);
  const languagePreference =
    languages.length > 0 ? languages : DEFAULT_SUBTITLE_LANGUAGES;
  const midLimit = getOptionLimit(options.limit, config.maxItemsPerMid, 50);
  const pageLimit = getOptionLimit(options.limit, config.maxPagesPerVideo, 50);
  const queryLimit = getOptionLimit(options.limit, config.maxItemsPerQuery, 20);

  const refs: BilibiliVideoRef[] = [];
  for (const value of normalizeStringArray(config.videos)) {
    const ref = await resolveVideoRef(value, client);
    if (ref) {
      refs.push(ref);
    } else {
      warnings.push(`Not a bilibili video reference: ${value}`);
    }
  }
  for (const mid of normalizeStringArray(config.mids)) {
    if (!/^\d+$/u.test(mid)) {
      warnings.push(`Not a bilibili user id: ${mid}`);
      continue;
    }
    try {
      const list = await client.api<{ list?: { vlist?: { bvid: string }[] } }>(
        "/x/space/wbi/arc/search",
        { mid, pn: 1, ps: midLimit },
        { wbi: true },
      );
      for (const item of (list.list?.vlist ?? []).slice(0, midLimit)) {
        refs.push({ bvid: item.bvid });
      }
    } catch (error) {
      warnings.push(`mid ${mid}: ${getErrorMessage(error)}`);
    }
  }
  for (const query of normalizeStringArray(config.queries)) {
    try {
      const search = await client.api<{ result?: { bvid: string }[] }>(
        "/x/web-interface/wbi/search/type",
        {
          keyword: query,
          page: 1,
          page_size: queryLimit,
          search_type: "video",
        },
        { wbi: true },
      );
      for (const item of (search.result ?? []).slice(0, queryLimit)) {
        refs.push({ bvid: item.bvid });
      }
    } catch (error) {
      warnings.push(`query ${query}: ${getErrorMessage(error)}`);
    }
  }

  const videos: {
    bvid: string;
    captionLanguages: string[];
    hasAiSummary: boolean;
    title: string;
  }[] = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    const key = ref.bvid ?? `av${ref.aid}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    try {
      const view = await client.api<BilibiliView>(
        "/x/web-interface/view",
        ref.bvid ? { bvid: ref.bvid } : { aid: ref.aid },
      );
      const captions: { language: string; text: string }[] = [];
      for (const page of (view.pages ?? []).slice(0, pageLimit)) {
        const caption = await fetchCaption(
          client,
          view,
          page,
          languagePreference,
        );
        if (caption) {
          captions.push(caption);
        }
      }
      const summary =
        config.includeAiSummary && cookie
          ? await fetchAiSummary(client, view).catch((error: unknown) => {
              warnings.push(`${view.bvid} summary: ${getErrorMessage(error)}`);
              return null;
            })
          : null;
      rawFiles.push(
        await writeRawText(
          "bilibili",
          runId,
          `${view.bvid}.md`,
          renderVideoMarkdown(view, captions, summary),
        ),
      );
      videos.push({
        bvid: view.bvid,
        captionLanguages: captions.map((caption) => caption.language),
        hasAiSummary: summary !== null,
        title: view.title,
      });
      if (captions.length === 0) {
        warnings.push(
          `${view.bvid}: no captions available${cookie ? "" : " (login required)"}`,
        );
      }
    } catch (error) {
      warnings.push(`${key}: ${getErrorMessage(error)}`);
    }
  }

  if (videos.length > 0) {
    rawFiles.push(
      await writeRawJson("bilibili", runId, "bilibili-results.json", {
        fetchedAt: new Date().toISOString(),
        instanceId: options.instanceId,
        videos,
      }),
    );
  }

  await writeConnectorState(
    "bilibili",
    updateStateWithRun(state, {
      at: new Date().toISOString(),
      rawFiles,
      runId,
      status: videos.length > 0 ? "success" : "skipped",
      warnings,
    }),
  );

  return {
    connectorId: "bilibili",
    message: `Captured ${videos.length} bilibili video(s).`,
    rawFiles,
    runId,
    statePath,
    status: videos.length > 0 ? "success" : "skipped",
    warnings,
  };
}

function buildCookie(): string | null {
  const sessdata = process.env[OPENWIKI_BILIBILI_SESSDATA_ENV_KEY]?.trim();
  if (!sessdata) {
    return null;
  }
  const parts = [`SESSDATA=${sessdata}`];
  const biliJct = process.env[OPENWIKI_BILIBILI_BILI_JCT_ENV_KEY]?.trim();
  const dedeUserId = process.env[OPENWIKI_BILIBILI_DEDEUSERID_ENV_KEY]?.trim();
  if (biliJct) {
    parts.push(`bili_jct=${biliJct}`);
  }
  if (dedeUserId) {
    parts.push(`DedeUserID=${dedeUserId}`);
  }
  return parts.join("; ");
}

type BilibiliClient = {
  api: <T>(
    path: string,
    params: Record<string, string | number | undefined>,
    options?: { wbi?: boolean },
  ) => Promise<T>;
  resolveUrl: (url: string) => Promise<string>;
};

function createBilibiliClient(cookie: string | null): BilibiliClient {
  const headers: Record<string, string> = {
    Referer: "https://www.bilibili.com/",
    "User-Agent": USER_AGENT,
  };
  if (cookie) {
    headers.Cookie = cookie;
  }
  let wbiKeys: Promise<{ imgKey: string; subKey: string }> | null = null;

  async function getWbiKeys(): Promise<{ imgKey: string; subKey: string }> {
    wbiKeys ??= (async () => {
      const response = await fetchWithResilience(
        `${API_BASE_URL}/x/web-interface/nav`,
        { headers },
      );
      const payload = (await response.json()) as {
        data?: { wbi_img?: { img_url?: string; sub_url?: string } };
      };
      const imgKey = keyFromUrl(payload.data?.wbi_img?.img_url);
      const subKey = keyFromUrl(payload.data?.wbi_img?.sub_url);
      if (!imgKey || !subKey) {
        throw new Error("bilibili nav did not return WBI keys");
      }
      return { imgKey, subKey };
    })();
    return await wbiKeys;
  }

  return {
    async api<T>(
      path: string,
      params: Record<string, string | number | undefined>,
      options: { wbi?: boolean } = {},
    ): Promise<T> {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) {
          query.set(key, String(value));
        }
      }
      let search = query.toString();
      if (options.wbi) {
        const { imgKey, subKey } = await getWbiKeys();
        search = signWbi(query, imgKey, subKey);
      }
      const response = await fetchWithResilience(
        `${API_BASE_URL}${path}?${search}`,
        { headers },
      );
      const payload = (await response.json()) as {
        code?: number;
        data?: T;
        message?: string;
      };
      if (payload.code !== 0) {
        throw new Error(
          `bilibili ${path} failed: ${payload.code} ${payload.message ?? ""}`.trim(),
        );
      }
      return payload.data as T;
    },
    async resolveUrl(url: string): Promise<string> {
      const response = await fetchWithResilience(url, { headers });
      return response.url;
    },
  };
}

function keyFromUrl(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  return url.split("/").pop()?.split(".")[0] ?? null;
}

function signWbi(
  query: URLSearchParams,
  imgKey: string,
  subKey: string,
): string {
  const rawKey = imgKey + subKey;
  const mixinKey = MIXIN_KEY_ENC_TAB.map((index) => rawKey[index] ?? "")
    .join("")
    .slice(0, 32);
  const params = new URLSearchParams(query);
  params.set("wts", String(Math.round(Date.now() / 1000)));
  const sorted = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  const canonical = sorted
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value.replace(/[!'()*]/gu, ""))}`,
    )
    .join("&");
  const wRid = createHash("md5")
    .update(canonical + mixinKey)
    .digest("hex");
  return `${canonical}&w_rid=${wRid}`;
}

async function resolveVideoRef(
  value: string,
  client: BilibiliClient,
): Promise<BilibiliVideoRef | null> {
  const direct = parseVideoRef(value);
  if (direct) {
    return direct;
  }
  if (/^https?:\/\//u.test(value)) {
    try {
      return parseVideoRef(await client.resolveUrl(value));
    } catch {
      return null;
    }
  }
  return null;
}

function parseVideoRef(value: string): BilibiliVideoRef | null {
  const trimmed = value.trim();
  const bvid = trimmed.match(/(BV[0-9A-Za-z]{10})/u)?.[1];
  if (bvid) {
    return { bvid };
  }
  const aid = trimmed.match(/(?:^|\/)av(\d+)/iu)?.[1];
  if (aid) {
    return { aid: Number(aid) };
  }
  return null;
}

async function fetchCaption(
  client: BilibiliClient,
  view: BilibiliView,
  page: BilibiliPage,
  languagePreference: string[],
): Promise<{ language: string; text: string } | null> {
  const player = await client.api<{
    subtitle?: { subtitles?: BilibiliSubtitle[] };
  }>(
    "/x/player/wbi/v2",
    { aid: view.aid, bvid: view.bvid, cid: page.cid },
    { wbi: true },
  );
  const subtitles = player.subtitle?.subtitles ?? [];
  const chosen =
    languagePreference
      .map((language) =>
        subtitles.find((subtitle) => subtitle.lan === language),
      )
      .find((subtitle) => subtitle !== undefined) ?? subtitles[0];
  if (!chosen?.subtitle_url) {
    return null;
  }
  const url = chosen.subtitle_url.startsWith("//")
    ? `https:${chosen.subtitle_url}`
    : chosen.subtitle_url;
  const response = await fetchWithResilience(url, {
    headers: { Referer: "https://www.bilibili.com/", "User-Agent": USER_AGENT },
  });
  const body = (await response.json()) as BilibiliSubtitleBody;
  const lines = (body.body ?? []).map(
    (line) => `[${formatTimestamp(line.from)}] ${line.content}`,
  );
  if (lines.length === 0) {
    return null;
  }
  return {
    language: chosen.lan,
    text:
      view.pages.length > 1
        ? `### P${page.cid} ${page.part}\n\n${lines.join("\n")}`
        : lines.join("\n"),
  };
}

async function fetchAiSummary(
  client: BilibiliClient,
  view: BilibiliView,
): Promise<string | null> {
  const conclusion = await client.api<BilibiliConclusion>(
    "/x/web-interface/view/conclusion/get",
    {
      bvid: view.bvid,
      cid: view.pages[0]?.cid,
      up_mid: view.owner.mid,
    },
    { wbi: true },
  );
  const summary = conclusion.model_result?.summary?.trim();
  if (!summary) {
    return null;
  }
  const outline = (conclusion.model_result?.outline ?? [])
    .flatMap((section) => section.part_outline ?? [])
    .map((part) => `- ${part.content}`)
    .join("\n");
  return outline ? `${summary}\n\n${outline}` : summary;
}

function renderVideoMarkdown(
  view: BilibiliView,
  captions: { language: string; text: string }[],
  summary: string | null,
): string {
  const sections = [
    `# ${view.title}`,
    "",
    `- URL: https://www.bilibili.com/video/${view.bvid}`,
    `- UP: ${view.owner.name} (mid ${view.owner.mid})`,
    `- Published: ${new Date(view.pubdate * 1000).toISOString()}`,
    "",
    "## Description",
    "",
    view.desc || "(empty)",
  ];
  if (summary) {
    sections.push("", "## AI summary", "", summary);
  }
  for (const caption of captions) {
    sections.push("", `## Captions (${caption.language})`, "", caption.text);
  }
  return `${sections.join("\n")}\n`;
}

function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function getOptionLimit(
  optionLimit: number | undefined,
  configured: number | undefined,
  max: number,
): number {
  const value = optionLimit ?? configured ?? max;
  return Math.max(1, Math.min(max, Math.floor(value)));
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
