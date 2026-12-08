import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

const originalHome = process.env.HOME;
const originalUserProfile = process.env.USERPROFILE;
const originalSessdata = process.env.OPENWIKI_BILIBILI_SESSDATA;
const tempHomes: string[] = [];

const VIDEO = {
  aid: 170001,
  bvid: "BV1xx411c7mD",
  desc: "A talk about testing.",
  owner: { mid: 2, name: "UP host" },
  pages: [{ cid: 9, duration: 120, part: "Part 1" }],
  pubdate: 1_700_000_000,
  title: "Test talk",
};

type ConnectorStateDump = {
  runs: { rawFiles: string[]; status: string; warnings: string[] }[];
};

async function createTempHome(): Promise<string> {
  const home = await mkdtemp(path.join(tmpdir(), "openwiki-bilibili-"));
  tempHomes.push(home);
  return home;
}

async function writeBilibiliConfig(
  home: string,
  config: unknown,
): Promise<void> {
  const dir = path.join(home, ".openwiki", "connectors", "bilibili");
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, "config.json"),
    `${JSON.stringify(config, null, 2)}\n`,
    "utf8",
  );
}

async function loadBilibiliConnector(home: string) {
  vi.resetModules();
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  const { createBilibiliConnector } =
    await import("../../../src/connectors/sources/bilibili.ts");
  return createBilibiliConnector();
}

function mockBilibiliApi(options: {
  searchResults?: { bvid: string }[];
  subtitles?: { lan: string; subtitle_url: string }[];
  summary?: string;
  vlist?: { bvid: string }[];
}): void {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : String(input);
      const json = (data: unknown) =>
        Promise.resolve({
          json: () => Promise.resolve({ code: 0, data }),
          ok: true,
          status: 200,
          url,
        });
      if (url.includes("/x/web-interface/nav")) {
        return json({
          wbi_img: {
            img_url: "https://i0.hdslb.com/bfs/wbi/imgkey0123456789.png",
            sub_url: "https://i0.hdslb.com/bfs/wbi/subkey0123456789.png",
          },
        });
      }
      if (url.includes("/x/web-interface/view?")) {
        return json(VIDEO);
      }
      if (url.includes("/x/player/wbi/v2")) {
        return json({ subtitle: { subtitles: options.subtitles ?? [] } });
      }
      if (url.includes("sub.json")) {
        return Promise.resolve({
          json: () =>
            Promise.resolve({
              body: [{ content: "hello world", from: 65 }],
            }),
          ok: true,
          status: 200,
          url,
        });
      }
      if (url.includes("/x/web-interface/view/conclusion/get")) {
        return json({
          model_result: { summary: options.summary ?? "" },
        });
      }
      if (url.includes("/x/space/wbi/arc/search")) {
        return json({ list: { vlist: options.vlist ?? [] } });
      }
      if (url.includes("/x/web-interface/wbi/search/type")) {
        return json({ result: options.searchResults ?? [] });
      }
      throw new Error(`unexpected fetch: ${url}`);
    }),
  );
}

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env.HOME = originalHome;
  process.env.USERPROFILE = originalUserProfile;
  if (originalSessdata === undefined) {
    delete process.env.OPENWIKI_BILIBILI_SESSDATA;
  } else {
    process.env.OPENWIKI_BILIBILI_SESSDATA = originalSessdata;
  }
  await Promise.all(
    tempHomes
      .splice(0)
      .map((home) => rm(home, { force: true, recursive: true })),
  );
});

describe("bilibili connector", () => {
  test("captures public metadata without a cookie and warns about captions", async () => {
    const home = await createTempHome();
    delete process.env.OPENWIKI_BILIBILI_SESSDATA;
    await writeBilibiliConfig(home, {
      enabled: true,
      videos: ["https://www.bilibili.com/video/BV1xx411c7mD"],
    });
    mockBilibiliApi({});
    const connector = await loadBilibiliConnector(home);

    const result = await connector.ingest();

    expect(result.status).toBe("success");
    expect(result.warnings.join(" ")).toContain("login required");
    const markdown = await readFile(result.rawFiles[0], "utf8");
    expect(markdown).toContain("# Test talk");
    expect(markdown).toContain("A talk about testing.");
    expect(markdown).not.toContain("## Captions");
  });

  test("captures captions and AI summary with a login cookie", async () => {
    const home = await createTempHome();
    process.env.OPENWIKI_BILIBILI_SESSDATA = "session-cookie";
    await writeBilibiliConfig(home, {
      enabled: true,
      videos: ["BV1xx411c7mD"],
    });
    mockBilibiliApi({
      subtitles: [{ lan: "zh-CN", subtitle_url: "//example.test/sub.json" }],
      summary: "Key points from the AI summary.",
    });
    const connector = await loadBilibiliConnector(home);

    const result = await connector.ingest();

    expect(result.status).toBe("success");
    const markdown = await readFile(result.rawFiles[0], "utf8");
    expect(markdown).toContain("## Captions (zh-CN)");
    expect(markdown).toContain("[01:05] hello world");
    expect(markdown).toContain("## AI summary");
    expect(markdown).toContain("Key points from the AI summary.");
    const state = JSON.parse(
      await readFile(
        path.join(home, ".openwiki", "connectors", "bilibili", "state.json"),
        "utf8",
      ),
    ) as ConnectorStateDump;
    expect(state.runs[0]?.status).toBe("success");
  });

  test("expands UP host mids into their latest videos", async () => {
    const home = await createTempHome();
    await writeBilibiliConfig(home, {
      enabled: true,
      maxItemsPerMid: 5,
      mids: ["2"],
      videos: [],
    });
    mockBilibiliApi({ vlist: [{ bvid: "BV1xx411c7mD" }] });
    const connector = await loadBilibiliConnector(home);

    const result = await connector.ingest();

    expect(result.status).toBe("success");
    expect(
      result.rawFiles.some((file) => file.endsWith("BV1xx411c7mD.md")),
    ).toBe(true);
  });

  test("searches keywords and ingests the top videos", async () => {
    const home = await createTempHome();
    await writeBilibiliConfig(home, {
      enabled: true,
      maxItemsPerQuery: 3,
      queries: ["rust tutorial"],
      videos: [],
    });
    mockBilibiliApi({ searchResults: [{ bvid: "BV1xx411c7mD" }] });
    const connector = await loadBilibiliConnector(home);

    const result = await connector.ingest();

    expect(result.status).toBe("success");
    expect(
      result.rawFiles.some((file) => file.endsWith("BV1xx411c7mD.md")),
    ).toBe(true);
  });

  test("skips with a warning for invalid video references", async () => {
    const home = await createTempHome();
    await writeBilibiliConfig(home, {
      enabled: true,
      videos: ["not-a-video"],
    });
    mockBilibiliApi({});
    const connector = await loadBilibiliConnector(home);

    const result = await connector.ingest();

    expect(result.status).toBe("skipped");
    expect(result.warnings.join(" ")).toContain(
      "Not a bilibili video reference",
    );
  });
});
