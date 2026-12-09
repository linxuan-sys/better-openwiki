# better openwiki

A leaner, self-hosted fork of [langchain-ai/openwiki](https://github.com/langchain-ai/openwiki) — one OpenAI-compatible engine, a frozen model catalog, zero telemetry, and a Bilibili connector for your personal knowledge wiki.

[English](#english) | [简体中文](#简体中文) | [日本語](#日本語) | [한국어](#한국어) | [Español](#español) | [Français](#français) | [Deutsch](#deutsch) | [Русский](#русский)

---

## English

### What this fork is

Forked from **langchain-ai/openwiki v0.9.0** (MIT). Upstream generates and maintains a repository wiki (`openwiki/`) plus a personal knowledge wiki (`~/.openwiki/wiki`) with evidence-backed claims. better openwiki keeps **every one of those features** and removes weight, foreign account requirements and dead surfaces. Nothing that worked upstream was cut.

**Naming:** the repository and the npm package are called `better-openwiki`; **every command stays exactly as upstream** (`openwiki …`, same flags, same MCP server name). No `better` prefix anywhere in the CLI. It also installs as a **Pi plugin** natively (`pi` field in package.json: extension + skills), e.g. `pi install npm:better-openwiki`.

### What changed, where, and why

| Change                                         | Where                                                                                           | Why                                                                                                                                                                                                                                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Single model engine: only `ChatOpenAI` remains | `src/agent/index.ts` (`createModel`), `src/config/constants.ts`                                 | Upstream shipped 5 vendor SDKs (Anthropic, Google, Bedrock, Vertex, OpenRouter) for protocols/auth you never use. Every provider now speaks OpenAI-compatible HTTP through one engine; Anthropic/Gemini survive as official compatible-endpoint presets.                       |
| Frozen model catalog from models.dev           | `src/config/models-catalog.json`, `scripts/sync-models.mjs`                                     | 288 providers / ~7.5k models, filtered to tool-calling text models, embedded at build time. End users never fetch it at runtime; maintainers refresh with `pnpm sync:models`.                                                                                                  |
| Chinese provider presets                       | catalog + setup menus                                                                           | DeepSeek, Alibaba Bailian, Moonshot/Kimi, Z.ai, SiliconFlow, Volcengine, MiniMax, Qianfan, Tencent Hunyuan, Ollama — each with its own API-key env var so switching presets never overwrites another key.                                                                      |
| One custom entry, always last                  | `openai-compatible` preset                                                                      | Your own gateway: base URL + API key + free-text model ID. No other "custom" paths exist.                                                                                                                                                                                      |
| Reworked `/provider` and `/model` flow         | `src/cli/components/chat.tsx`, `src/cli/app/app.tsx`                                            | `/provider` stores a key only (Esc writes nothing); `/model` lists models grouped by providers you actually have keys for, then chains the reasoning-effort menu. Writing any model always persists a usable provider, so the header never shows `No` after a manual model ID. |
| Configurable default output language           | `OPENWIKI_LANGUAGE` in `~/.openwiki/.env`, `src/agent/utils.ts`                                 | Precedence: `--language` flag (this run only) > repo's last-update record > env > `en`. The flag never writes config; permanent defaults are yours to edit.                                                                                                                    |
| Telemetry removed entirely                     | `src/telemetry/` reduced to error taxonomy                                                      | Upstream sent a PostHog event per run. This fork sends nothing, ever. Error classification helpers were kept because the CLI uses them.                                                                                                                                        |
| LangSmith removed root and branch              | connector dir, setup step, masked key prompt, `LANGSMITH_*`/`LANGCHAIN_*` env keys, diagnostics | An optional foreign observability SaaS added a setup step and env writes for a service you don't use. The `@langchain/*` engine packages stay — they are the agent runtime, not LangSmith.                                                                                     |
| Bilibili connector (new)                       | `src/connectors/sources/bilibili.ts`                                                            | Personal-wiki source for videos: metadata anonymously, captions + AI summary when logged in. Plain TypeScript, WBI-signed requests, no external CLI or MCP. See the detailed guide below.                                                                                      |
| Full-screen TUI with scrolling                 | `src/cli/cli.tsx`, `src/cli/components/scroll-shell.tsx`                                        | Alternate-screen mode via `fullscreen-ink` + `ink-scroll-view` (0.5 MB combined), mouse-wheel scrolling, crash-safe screen restore.                                                                                                                                            |
| Block-art logo                                 | `src/cli/components/header.tsx`                                                                 | ANSI-shadow `OPEN WIKI` banner, auto-hidden on narrow terminals.                                                                                                                                                                                                               |

### Size

Upstream global install: **356 MB**. This fork's production dependencies: **180 MB** (+4 MB build output) — **176 MB saved**, measured by installing production deps only into a clean directory. `better-sqlite3` (11 MB) stays: the LangGraph checkpoint saver requires it and Node's built-in `node:sqlite` cannot replace that package without a rewrite.

### Bilibili connector — step by step

The connector ingests Bilibili videos into your personal wiki. Anonymous access fetches titles, uploaders, descriptions and publish dates. **Captions and the AI summary require your login session**, because Bilibili only serves subtitle URLs to logged-in users.

**1. Log in with your browser.** Open <https://www.bilibili.com> in Chromium/Chrome and sign in (QR code from the mobile app is fine).

**2. Open DevTools.** Press `F12` (or `Ctrl+Shift+I`), go to **Application → Storage → Cookies → `https://www.bilibili.com`**.

**3. Copy three cookie values.** In the cookie table find and copy the _Value_ column of:

| Cookie       | Env var                        |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA` is HttpOnly, so `document.cookie` in the console will **not** show it — the Application panel will.

**4. Put them in `~/.openwiki/.env`** (the file is created with mode 0600):

```bash
OPENWIKI_BILIBILI_SESSDATA="paste-value-here"
OPENWIKI_BILIBILI_BILI_JCT="paste-value-here"
OPENWIKI_BILIBILI_DEDEUSERID="paste-value-here"
```

⚠️ These cookies **are your login session**. Treat them like passwords: never paste them into chats, issues or screenshots.

**5. Tell the connector what to fetch** in `~/.openwiki/connectors/bilibili/config.json`:

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos`: BV IDs or full video URLs — exactly the videos you want.
- `mids`: uploader IDs; the connector expands each uploader's recent uploads (up to `maxItemsPerMid`).
- `queries`: keyword searches; the connector ingests the top videos per query (up to `maxItemsPerQuery`). Host agents (Claude Code, Pi, and every other MCP integration) can call the `openwiki_ingest_connector` tool with `videos`, `mids` or `queries` directly.
- `includeAiSummary`: fetch Bilibili's own AI conclusion when available (login required).

**6. Run it.**

```bash
openwiki ingest bilibili
```

Each video becomes one Markdown page in your personal wiki: title, URL, uploader, publish time, description, AI summary, and timestamped captions (`[mm:ss] text`, multi-part videos split per part), plus a `bilibili-results.json` run report. Without cookies the run still succeeds and warns that captions need login — it never fails silently.

### Build & run

```bash
pnpm install
pnpm run build          # compiles dist/ and embeds the model catalog
node dist/cli/cli.js --init
```

Link it as your `openwiki` command if you want it to replace the upstream global install.

---

## 简体中文

### 这个 fork 是什么

Fork 自 **langchain-ai/openwiki v0.9.0**（MIT）。上游生成并维护仓库 wiki（`openwiki/`）与个人知识 wiki（`~/.openwiki/wiki`），带证据溯源。better openwiki **保留全部功能**，只减重量、减国外账号依赖、减死界面。上游能用的一个没砍。

**命名：** 仓库名与 npm 包名都叫 `better-openwiki`；**所有命令与原版完全一致**（`openwiki …`、同参数、同 MCP 服务名），CLI 里没有任何 `better` 前缀。也原生支持作为 **Pi 插件**安装（package.json 的 `pi` 字段：扩展 + skills），例如 `pi install npm:better-openwiki`。

### 改在哪、有什么用、为什么改

| 改动                             | 位置                                                                       | 原因                                                                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 单模型引擎：只留 `ChatOpenAI`    | `src/agent/index.ts`（`createModel`）、`src/config/constants.ts`           | 上游带 5 家厂商 SDK（Anthropic、Google、Bedrock、Vertex、OpenRouter），协议/认证你根本用不到。现在所有厂商走同一个 OpenAI 兼容引擎；Anthropic/Gemini 以官方兼容端点预设保留。 |
| models.dev 冻结模型清单          | `src/config/models-catalog.json`、`scripts/sync-models.mjs`                | 288 家 / 约 7500 模型，筛出支持工具调用的文本模型，构建期内嵌。终端用户运行时不联网；维护者 `pnpm sync:models` 刷新。                                                         |
| 国产厂商预设                     | 清单 + setup 菜单                                                          | DeepSeek、阿里百炼、Kimi、Z.ai、硅基流动、火山方舟、MiniMax、千帆、腾讯混元、Ollama——每家独立 API Key 环境变量，切预设不会互相覆盖 key。                                      |
| 唯一自定义入口，永远置尾         | `openai-compatible` 预设                                                   | 自建网关：baseURL + API key + 自由文本模型名。没有第二条"自定义"路。                                                                                                          |
| `/provider` 与 `/model` 流程重做 | `src/cli/components/chat.tsx`、`src/cli/app/app.tsx`                       | `/provider` 只存 key（Esc 不写任何东西）；`/model` 按你已有 key 的厂商分组列模型，回车后自动接 reasoning effort 菜单。手打模型名也永远落一个可用厂商，顶栏不会再显示 `No`。   |
| 默认输出语言可配置               | `~/.openwiki/.env` 的 `OPENWIKI_LANGUAGE`、`src/agent/utils.ts`            | 优先级：`--language`（仅当次）> 仓库上次记录 > env > `en`。flag 绝不写配置；永久默认由你自己改文件。                                                                          |
| 遥测连根删                       | `src/telemetry/` 只留错误分类                                              | 上游每次运行发 PostHog 事件。本 fork 永远不发任何东西。错误分类工具保留，CLI 在用。                                                                                           |
| LangSmith 连根拔                 | 连接器目录、setup 步骤、掩码输入、`LANGSMITH_*`/`LANGCHAIN_*` env 键、诊断 | 一个国外可观测 SaaS 的可选开关，白多一步 setup 和 env 写入。`@langchain/*` 引擎包保留——那是 agent 运行时，不是 LangSmith。                                                    |
| B 站连接器（新增）               | `src/connectors/sources/bilibili.ts`                                       | 个人 wiki 的视频源：匿名抓元数据，登录抓字幕 + AI 摘要。纯 TypeScript、WBI 签名、无外部 CLI/MCP。详细教程见下。                                                               |
| 全屏 TUI + 滚动                  | `src/cli/cli.tsx`、`src/cli/components/scroll-shell.tsx`                   | `fullscreen-ink` + `ink-scroll-view`（合计 0.5MB）进 alternate-screen，滚轮滚动，崩溃也能恢复屏幕。                                                                           |
| 块状艺术字                       | `src/cli/components/header.tsx`                                            | ANSI-shadow `OPEN WIKI` 横幅，窄终端自动收起。                                                                                                                                |

### 体积

上游全局安装 **356MB**；本 fork 生产依赖 **180MB**（+4MB 编译产物）——**已省 176MB**，干净目录纯生产依赖真装实测。`better-sqlite3`（11MB）保留：LangGraph 存档 saver 硬绑它，Node 内置 `node:sqlite` 换不掉现成包（除非重写）。

### B 站连接器——手把手

连接器把 B 站视频收进个人 wiki。匿名能抓标题、UP 主、简介、发布时间。**字幕和 AI 摘要需要你的登录态**，因为 B 站只给登录用户发字幕 URL。

**1. 浏览器登录。** Chromium/Chrome 打开 <https://www.bilibili.com> 登录（手机 App 扫码即可）。

**2. 开 DevTools。** `F12`（或 `Ctrl+Shift+I`）→ **Application → Storage → Cookies → `https://www.bilibili.com`**。

**3. 复制三个 cookie 的值。** 在 cookie 表里找这三行，复制 _Value_ 列：

| Cookie       | 环境变量                       |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA` 是 HttpOnly，控制台 `document.cookie` **看不到**它——Application 面板看得到。

**4. 写进 `~/.openwiki/.env`**（文件权限 0600）：

```bash
OPENWIKI_BILIBILI_SESSDATA="粘贴值"
OPENWIKI_BILIBILI_BILI_JCT="粘贴值"
OPENWIKI_BILIBILI_DEDEUSERID="粘贴值"
```

⚠️ 这些 cookie **等价于你的登录会话**，当密码对待：别贴聊天、别发 issue、别进截图。

**5. 告诉连接器抓什么**：`~/.openwiki/connectors/bilibili/config.json`

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos`：BV 号或完整视频 URL，指哪抓哪。
- `mids`：UP 主 ID，自动展开其最近投稿（上限 `maxItemsPerMid`）。
- `queries`：关键词搜索，每个词抓取排名靠前的视频（上限 `maxItemsPerQuery`）。宿主 Agent（Claude Code、Pi 及其他 MCP 集成）可直接调用 `openwiki_ingest_connector` 工具传 `videos`/`mids`/`queries`。
- `includeAiSummary`：有 B 站官方 AI 结论就抓（需登录）。

**6. 跑。**

```bash
openwiki ingest bilibili
```

每个视频生成一页 Markdown：标题、URL、UP 主、发布时间、简介、AI 摘要、带时间戳字幕（`[mm:ss] 文本`，多 P 视频分段），外加 `bilibili-results.json` 运行报告。没 cookie 也能跑成功，只是警告字幕需登录——绝不静默失败。

### 编译与运行

```bash
pnpm install
pnpm run build          # 编译 dist/ 并内嵌模型清单
node dist/cli/cli.js --init
```

想替换上游全局命令就把它 link 成你的 `openwiki`。

---

## 日本語

### この fork について

**langchain-ai/openwiki v0.9.0**（MIT）から fork しました。上流はリポジトリ wiki（`openwiki/`）と個人知識 wiki（`~/.openwiki/wiki`）を、根拠付きの記述とともに生成・維持します。better openwiki は**それらの機能をすべて保持**し、重量・海外アカウント要件・使われない画面だけを削りました。上流で動いていたものは一つも削っていません。

**命名：** リポジトリ名と npm パッケージ名は `better-openwiki` です。**すべてのコマンドは上流と完全に同一**です（`openwiki …`、同じフラグ、同じ MCP サーバー名）。CLI に `better` 接頭辞は一切ありません。また **Pi プラグイン**としてネイティブにインストールできます（package.json の `pi` フィールド：拡張 + skills）。例：`pi install npm:better-openwiki`。

### 何を・どこで・なぜ変えたか

| 変更                                      | 場所                                                                                                     | 理由                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 単一モデルエンジン：`ChatOpenAI` のみ残す | `src/agent/index.ts`（`createModel`）、`src/config/constants.ts`                                         | 上流は 5 社のベンダー SDK（Anthropic、Google、Bedrock、Vertex、OpenRouter）を同梱していましたが、そのプロトコル/認証は使いません。現在はすべての provider が 1 つのエンジン経由で OpenAI 互換 HTTP を話します。Anthropic/Gemini は公式互換エンドポイントのプリセットとして残ります。                                          |
| models.dev 由来の凍結モデル catalog       | `src/config/models-catalog.json`、`scripts/sync-models.mjs`                                              | 288 provider / 約 7.5k モデル。ツール呼び出し対応のテキストモデルに絞り込み、ビルド時に埋め込みます。エンドユーザーは実行時に取得しません。メンテナーは `pnpm sync:models` で更新します。                                                                                                                                     |
| 中国系 provider プリセット                | catalog + セットアップメニュー                                                                           | DeepSeek、Alibaba Bailian、Moonshot/Kimi、Z.ai、SiliconFlow、Volcengine、MiniMax、Qianfan、Tencent Hunyuan、Ollama — それぞれ専用の API キー環境変数を持つため、プリセットを切り替えても他のキーを上書きしません。                                                                                                            |
| カスタム入口は 1 つ、常に最後             | `openai-compatible` プリセット                                                                           | 自作ゲートウェイ用：base URL + API キー + 自由入力のモデル ID。他の「カスタム」経路は存在しません。                                                                                                                                                                                                                           |
| `/provider` と `/model` のフローを再設計  | `src/cli/components/chat.tsx`、`src/cli/app/app.tsx`                                                     | `/provider` はキーだけを保存します（Esc では何も書き込みません）。`/model` は実際にキーを持っている provider ごとにモデルをグループ表示し、続けて reasoning-effort メニューへ進みます。どのモデルを書いても必ず利用可能な provider が保存されるため、モデル ID を手動入力した後にヘッダーが `No` を表示することはありません。 |
| デフォルト出力言語を設定可能              | `~/.openwiki/.env` の `OPENWIKI_LANGUAGE`、`src/agent/utils.ts`                                          | 優先順位：`--language` フラグ（その実行のみ）> リポジトリの最終更新記録 > env > `en`。フラグは設定を書き込みません。恒久的なデフォルトは自分で編集します。                                                                                                                                                                    |
| テレメトリを完全削除                      | `src/telemetry/` はエラー分類のみ                                                                        | 上流は実行ごとに PostHog イベントを送信していました。この fork は一切送信しません。エラー分類ヘルパーは CLI が使うため残しました。                                                                                                                                                                                            |
| LangSmith を根こそぎ削除                  | connector ディレクトリ、セットアップ手順、マスク付きキー入力、`LANGSMITH_*`/`LANGCHAIN_*` env キー、診断 | 使わない海外の観測 SaaS のために、セットアップ手順と env 書き込みが増えていました。`@langchain/*` エンジンパッケージは残します — これらは agent ランタイムであり、LangSmith ではありません。                                                                                                                                  |
| Bilibili connector（新規）                | `src/connectors/sources/bilibili.ts`                                                                     | 個人 wiki 用の動画ソース：匿名でメタデータ、ログイン時は字幕 + AI 要約を取得します。純粋な TypeScript、WBI 署名リクエスト、外部 CLI や MCP は不要です。詳細なガイドは下記を参照してください。                                                                                                                                 |
| スクロール付き全画面 TUI                  | `src/cli/cli.tsx`、`src/cli/components/scroll-shell.tsx`                                                 | `fullscreen-ink` + `ink-scroll-view`（合計 0.5 MB）による alternate-screen モード、マウスホイールスクロール、クラッシュ時も安全に画面を復元します。                                                                                                                                                                           |
| ブロックアートロゴ                        | `src/cli/components/header.tsx`                                                                          | ANSI-shadow の `OPEN WIKI` バナー。狭いターミナルでは自動的に非表示になります。                                                                                                                                                                                                                                               |

### サイズ

上流のグローバルインストール：**356 MB**。この fork の本番依存：**180 MB**（+4 MB のビルド出力）— **176 MB 削減**。クリーンなディレクトリに本番依存のみをインストールして実測しました。`better-sqlite3`（11 MB）は残します：LangGraph のチェックポイント saver がこれを必要とし、Node 組み込みの `node:sqlite` では書き換えなしに代替できません。

### Bilibili connector — 手順

この connector は Bilibili 動画を個人 wiki に ingest します。匿名アクセスではタイトル、投稿者、説明、公開日を取得できます。**字幕と AI 要約にはログインセッションが必要**です。Bilibili は字幕 URL をログインユーザーにしか提供しないためです。

**1. ブラウザでログインします。** Chromium/Chrome で <https://www.bilibili.com> を開いてログインします（モバイルアプリの QR コードでも構いません）。

**2. DevTools を開きます。** `F12`（または `Ctrl+Shift+I`）を押し、**Application → Storage → Cookies → `https://www.bilibili.com`** へ進みます。

**3. 3 つの cookie 値をコピーします。** cookie テーブルで次の行を見つけ、_Value_ 列をコピーします：

| Cookie       | 環境変数                       |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA` は HttpOnly なので、コンソールの `document.cookie` には**表示されません** — Application パネルには表示されます。

**4. `~/.openwiki/.env` に書き込みます**（ファイルはモード 0600 で作成されます）：

```bash
OPENWIKI_BILIBILI_SESSDATA="paste-value-here"
OPENWIKI_BILIBILI_BILI_JCT="paste-value-here"
OPENWIKI_BILIBILI_DEDEUSERID="paste-value-here"
```

⚠️ これらの cookie は**あなたのログインセッションそのもの**です。パスワードと同じように扱ってください：チャット、issue、スクリーンショットには決して貼り付けないでください。

**5. connector に取得対象を伝えます**：`~/.openwiki/connectors/bilibili/config.json`

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos`：BV ID または完全な動画 URL — 取得したい動画をそのまま指定します。
- `mids`：投稿者 ID。connector は各投稿者の最近の投稿を展開します（上限 `maxItemsPerMid`）。
- `includeAiSummary`：利用可能な場合は Bilibili 公式の AI 結論を取得します（ログインが必要）。

**6. 実行します。**

```bash
openwiki ingest bilibili
```

各動画は個人 wiki の 1 つの Markdown ページになります：タイトル、URL、投稿者、公開時刻、説明、AI 要約、タイムスタンプ付き字幕（`[mm:ss] テキスト`、複数パートの動画はパートごとに分割）。さらに `bilibili-results.json` の実行レポートも出力されます。cookie がなくても実行は成功し、字幕にはログインが必要だと警告します — 黙って失敗することはありません。

### ビルドと実行

```bash
pnpm install
pnpm run build          # compiles dist/ and embeds the model catalog
node dist/cli/cli.js --init
```

上流のグローバルインストールを置き換えたい場合は、これを自分の `openwiki` コマンドとしてリンクしてください。

---

## 한국어

### 이 fork는 무엇인가

**langchain-ai/openwiki v0.9.0**(MIT)에서 fork했습니다. 업스트림은 저장소 wiki(`openwiki/`)와 개인 지식 wiki(`~/.openwiki/wiki`)를 근거 기반 서술과 함께 생성하고 유지합니다. better openwiki는 **그 모든 기능을 그대로 유지**하면서 무게, 해외 계정 요구 사항, 죽은 화면만 덜어냈습니다. 업스트림에서 동작하던 것은 아무것도 잘라내지 않았습니다.

**이름:** 저장소 이름과 npm 패키지 이름은 `better-openwiki`입니다. **모든 명령은 업스트림과 완전히 동일합니다**(`openwiki …`, 같은 플래그, 같은 MCP 서버 이름). CLI 어디에도 `better` 접두사는 없습니다. 또한 **Pi 플러그인**으로 네이티브 설치됩니다(package.json의 `pi` 필드: 확장 + skills). 예: `pi install npm:better-openwiki`.

### 무엇을, 어디서, 왜 바꿨는가

| 변경                                | 위치                                                                                      | 이유                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 단일 모델 엔진: `ChatOpenAI`만 남김 | `src/agent/index.ts`(`createModel`), `src/config/constants.ts`                            | 업스트림은 5개 벤더 SDK(Anthropic, Google, Bedrock, Vertex, OpenRouter)를 실었지만, 해당 프로토콜/인증은 전혀 쓰지 않습니다. 이제 모든 provider가 하나의 엔진을 통해 OpenAI 호환 HTTP로 통신합니다. Anthropic/Gemini는 공식 호환 엔드포인트 프리셋으로 남아 있습니다.                             |
| models.dev 기반 고정 모델 catalog   | `src/config/models-catalog.json`, `scripts/sync-models.mjs`                               | 288개 provider / 약 7.5k개 모델 중 도구 호출을 지원하는 텍스트 모델만 걸러 빌드 시점에 내장합니다. 최종 사용자는 런타임에 가져오지 않습니다. 관리자는 `pnpm sync:models`로 갱신합니다.                                                                                                            |
| 중국 provider 프리셋                | catalog + 설정 메뉴                                                                       | DeepSeek, Alibaba Bailian, Moonshot/Kimi, Z.ai, SiliconFlow, Volcengine, MiniMax, Qianfan, Tencent Hunyuan, Ollama — 각자 전용 API 키 환경 변수를 가지므로 프리셋을 바꿔도 다른 키를 덮어쓰지 않습니다.                                                                                           |
| 커스텀 진입점은 하나, 항상 마지막   | `openai-compatible` 프리셋                                                                | 자체 게이트웨이용: base URL + API 키 + 자유 입력 모델 ID. 다른 "커스텀" 경로는 없습니다.                                                                                                                                                                                                          |
| `/provider`와 `/model` 흐름 재작업  | `src/cli/components/chat.tsx`, `src/cli/app/app.tsx`                                      | `/provider`는 키만 저장합니다(Esc는 아무것도 기록하지 않습니다). `/model`은 실제로 키를 보유한 provider별로 모델을 묶어 보여준 뒤 reasoning-effort 메뉴로 이어집니다. 어떤 모델을 입력해도 항상 사용 가능한 provider가 저장되므로, 모델 ID를 직접 입력한 뒤 헤더에 `No`가 표시되는 일은 없습니다. |
| 기본 출력 언어 설정 가능            | `~/.openwiki/.env`의 `OPENWIKI_LANGUAGE`, `src/agent/utils.ts`                            | 우선순위: `--language` 플래그(해당 실행만) > 저장소의 마지막 업데이트 기록 > env > `en`. 플래그는 설정을 기록하지 않습니다. 영구 기본값은 직접 파일을 수정합니다.                                                                                                                                 |
| 텔레메트리 완전 제거                | `src/telemetry/`는 오류 분류만 남김                                                       | 업스트림은 실행마다 PostHog 이벤트를 보냈습니다. 이 fork는 어떤 것도 보내지 않습니다. 오류 분류 헬퍼는 CLI가 사용하므로 유지했습니다.                                                                                                                                                             |
| LangSmith 뿌리째 제거               | connector 디렉터리, 설정 단계, 마스킹된 키 입력, `LANGSMITH_*`/`LANGCHAIN_*` env 키, 진단 | 쓰지 않는 해외 관측 SaaS 때문에 설정 단계와 env 기록만 늘었습니다. `@langchain/*` 엔진 패키지는 유지합니다 — 이것들은 agent 런타임이지 LangSmith가 아닙니다.                                                                                                                                      |
| Bilibili connector(신규)            | `src/connectors/sources/bilibili.ts`                                                      | 개인 wiki용 동영상 소스: 익명으로 메타데이터, 로그인 시 자막 + AI 요약을 가져옵니다. 순수 TypeScript, WBI 서명 요청, 외부 CLI나 MCP 불필요. 자세한 안내는 아래를 참고하세요.                                                                                                                      |
| 스크롤 지원 전체 화면 TUI           | `src/cli/cli.tsx`, `src/cli/components/scroll-shell.tsx`                                  | `fullscreen-ink` + `ink-scroll-view`(합계 0.5 MB)로 alternate-screen 모드, 마우스 휠 스크롤, 충돌 시에도 안전한 화면 복원.                                                                                                                                                                        |
| 블록 아트 로고                      | `src/cli/components/header.tsx`                                                           | ANSI-shadow `OPEN WIKI` 배너. 좁은 터미널에서는 자동으로 숨겨집니다.                                                                                                                                                                                                                              |

### 크기

업스트림 전역 설치: **356 MB**. 이 fork의 프로덕션 의존성: **180 MB**(+4 MB 빌드 산출물) — **176 MB 절감**. 깨끗한 디렉터리에 프로덕션 의존성만 설치해 실측했습니다. `better-sqlite3`(11 MB)는 유지합니다: LangGraph 체크포인트 saver가 이를 필요로 하며, Node 내장 `node:sqlite`로는 재작성 없이 대체할 수 없습니다.

### Bilibili connector — 단계별 안내

이 connector는 Bilibili 동영상을 개인 wiki로 ingest합니다. 익명 접근으로는 제목, 업로더, 설명, 게시일을 가져올 수 있습니다. **자막과 AI 요약에는 로그인 세션이 필요합니다**. Bilibili는 로그인 사용자에게만 자막 URL을 제공하기 때문입니다.

**1. 브라우저로 로그인합니다.** Chromium/Chrome에서 <https://www.bilibili.com>을 열고 로그인합니다(모바일 앱 QR 코드도 됩니다).

**2. DevTools를 엽니다.** `F12`(또는 `Ctrl+Shift+I`)를 누르고 **Application → Storage → Cookies → `https://www.bilibili.com`**으로 이동합니다.

**3. cookie 값 세 개를 복사합니다.** cookie 테이블에서 다음 행을 찾아 _Value_ 열을 복사합니다:

| Cookie       | 환경 변수                      |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA`는 HttpOnly이므로 콘솔의 `document.cookie`에는 **보이지 않습니다** — Application 패널에는 보입니다.

**4. `~/.openwiki/.env`에 기록합니다**(파일은 0600 권한으로 생성됩니다):

```bash
OPENWIKI_BILIBILI_SESSDATA="paste-value-here"
OPENWIKI_BILIBILI_BILI_JCT="paste-value-here"
OPENWIKI_BILIBILI_DEDEUSERID="paste-value-here"
```

⚠️ 이 cookie들은 **곧 여러분의 로그인 세션**입니다. 비밀번호처럼 다루세요: 채팅, issue, 스크린샷에 절대 붙여넣지 마세요.

**5. connector에 가져올 대상을 알려줍니다**: `~/.openwiki/connectors/bilibili/config.json`

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos`: BV ID 또는 전체 동영상 URL — 원하는 동영상만 지정합니다.
- `mids`: 업로더 ID. connector가 각 업로더의 최근 업로드를 펼쳐 가져옵니다(상한 `maxItemsPerMid`).
- `includeAiSummary`: 가능하면 Bilibili 공식 AI 결론을 가져옵니다(로그인 필요).

**6. 실행합니다.**

```bash
openwiki ingest bilibili
```

각 동영상은 개인 wiki의 Markdown 페이지 하나가 됩니다: 제목, URL, 업로더, 게시 시각, 설명, AI 요약, 타임스탬프 자막(`[mm:ss] 텍스트`, 여러 파트 동영상은 파트별로 분할). 여기에 `bilibili-results.json` 실행 보고서가 더해집니다. cookie가 없어도 실행은 성공하며 자막에 로그인이 필요하다고 경고합니다 — 조용히 실패하는 일은 없습니다.

### 빌드와 실행

```bash
pnpm install
pnpm run build          # compiles dist/ and embeds the model catalog
node dist/cli/cli.js --init
```

업스트림 전역 설치를 대체하려면 이것을 여러분의 `openwiki` 명령으로 링크하세요.

---

## Español

### Qué es este fork

Fork de **langchain-ai/openwiki v0.9.0** (MIT). El proyecto original genera y mantiene un wiki del repositorio (`openwiki/`) más un wiki de conocimiento personal (`~/.openwiki/wiki`) con afirmaciones respaldadas por evidencia. better openwiki conserva **todas y cada una de esas funciones** y elimina peso, la exigencia de cuentas extranjeras y las interfaces muertas. No se recortó nada que funcionara en el proyecto original.

**Nomenclatura:** el repositorio y el paquete npm se llaman `better-openwiki`; **todos los comandos quedan exactamente igual que en el proyecto original** (`openwiki …`, mismas opciones, mismo nombre de servidor MCP). Ningún prefijo `better` en toda la CLI. También se instala de forma nativa como **plugin de Pi** (campo `pi` en package.json: extensión + skills), p. ej. `pi install npm:better-openwiki`.

### Qué cambió, dónde y por qué

| Cambio                                            | Dónde                                                                                                                                      | Por qué                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Motor de modelo único: solo queda `ChatOpenAI`    | `src/agent/index.ts` (`createModel`), `src/config/constants.ts`                                                                            | El proyecto original incluía 5 SDK de fabricantes (Anthropic, Google, Bedrock, Vertex, OpenRouter) para protocolos/autenticación que nunca usas. Ahora cada provider habla HTTP compatible con OpenAI a través de un único motor; Anthropic/Gemini sobreviven como preajustes oficiales de endpoints compatibles.                                   |
| catalog de modelos congelado de models.dev        | `src/config/models-catalog.json`, `scripts/sync-models.mjs`                                                                                | 288 providers / ~7.5k modelos, filtrados a modelos de texto con llamada a herramientas, embebidos durante la compilación. Los usuarios finales nunca lo descargan en tiempo de ejecución; los mantenedores lo actualizan con `pnpm sync:models`.                                                                                                    |
| Preajustes de provider chinos                     | catalog + menús de configuración                                                                                                           | DeepSeek, Alibaba Bailian, Moonshot/Kimi, Z.ai, SiliconFlow, Volcengine, MiniMax, Qianfan, Tencent Hunyuan, Ollama — cada uno con su propia variable de entorno para la clave de API, de modo que cambiar de preajuste nunca sobrescribe otra clave.                                                                                                |
| Una única entrada personalizada, siempre al final | preajuste `openai-compatible`                                                                                                              | Tu propia pasarela: URL base + clave de API + ID de modelo de texto libre. No existe ninguna otra ruta «personalizada».                                                                                                                                                                                                                             |
| Flujo de `/provider` y `/model` rediseñado        | `src/cli/components/chat.tsx`, `src/cli/app/app.tsx`                                                                                       | `/provider` solo guarda una clave (Esc no escribe nada); `/model` lista los modelos agrupados por los providers para los que realmente tienes clave y luego encadena el menú de esfuerzo de razonamiento. Escribir cualquier modelo siempre persiste un provider utilizable, por lo que la cabecera nunca muestra `No` tras un ID de modelo manual. |
| Idioma de salida predeterminado configurable      | `OPENWIKI_LANGUAGE` en `~/.openwiki/.env`, `src/agent/utils.ts`                                                                            | Precedencia: opción `--language` (solo esta ejecución) > registro de la última actualización del repositorio > env > `en`. La opción nunca escribe la configuración; los valores predeterminados permanentes los editas tú.                                                                                                                         |
| Telemetría eliminada por completo                 | `src/telemetry/` reducido a la taxonomía de errores                                                                                        | El proyecto original enviaba un evento de PostHog por ejecución. Este fork no envía nada, nunca. Se conservaron las utilidades de clasificación de errores porque la CLI las usa.                                                                                                                                                                   |
| LangSmith eliminado de raíz                       | directorio del connector, paso de configuración, entrada de clave enmascarada, claves de entorno `LANGSMITH_*`/`LANGCHAIN_*`, diagnósticos | Un SaaS extranjero de observabilidad opcional añadía un paso de configuración y escrituras en env para un servicio que no usas. Los paquetes de motor `@langchain/*` se mantienen: son el entorno de ejecución del agente, no LangSmith.                                                                                                            |
| connector Bilibili (nuevo)                        | `src/connectors/sources/bilibili.ts`                                                                                                       | Fuente de vídeos para el wiki personal: metadatos de forma anónima, subtítulos + resumen de IA con sesión iniciada. TypeScript puro, peticiones firmadas con WBI, sin CLI externa ni MCP. Consulta la guía detallada más abajo.                                                                                                                     |
| TUI a pantalla completa con desplazamiento        | `src/cli/cli.tsx`, `src/cli/components/scroll-shell.tsx`                                                                                   | Modo de pantalla alternativa mediante `fullscreen-ink` + `ink-scroll-view` (0.5 MB en total), desplazamiento con la rueda del ratón, restauración de pantalla a prueba de fallos.                                                                                                                                                                   |
| Logotipo de arte en bloques                       | `src/cli/components/header.tsx`                                                                                                            | Banner `OPEN WIKI` con sombra ANSI, se oculta automáticamente en terminales estrechas.                                                                                                                                                                                                                                                              |

### Tamaño

Instalación global del proyecto original: **356 MB**. Dependencias de producción de este fork: **180 MB** (+4 MB de salida de compilación) — **176 MB ahorrados**, medidos instalando solo las dependencias de producción en un directorio limpio. `better-sqlite3` (11 MB) se mantiene: el saver de checkpoints de LangGraph lo requiere y el `node:sqlite` integrado de Node no puede sustituir ese paquete sin una reescritura.

### Connector Bilibili — paso a paso

El connector realiza el ingest de vídeos de Bilibili en tu wiki personal. El acceso anónimo obtiene títulos, autores de las subidas, descripciones y fechas de publicación. **Los subtítulos y el resumen de IA requieren tu sesión iniciada**, porque Bilibili solo sirve las URL de subtítulos a usuarios con sesión iniciada.

**1. Inicia sesión con tu navegador.** Abre <https://www.bilibili.com> en Chromium/Chrome e inicia sesión (el código QR de la app móvil sirve).

**2. Abre DevTools.** Pulsa `F12` (o `Ctrl+Shift+I`) y ve a **Application → Storage → Cookies → `https://www.bilibili.com`**.

**3. Copia tres valores de cookie.** En la tabla de cookies, localiza y copia la columna _Value_ de:

| Cookie       | Variable de entorno            |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA` es HttpOnly, por lo que `document.cookie` en la consola **no** lo mostrará; el panel Application sí.

**4. Colócalos en `~/.openwiki/.env`** (el archivo se crea con modo 0600):

```bash
OPENWIKI_BILIBILI_SESSDATA="paste-value-here"
OPENWIKI_BILIBILI_BILI_JCT="paste-value-here"
OPENWIKI_BILIBILI_DEDEUSERID="paste-value-here"
```

⚠️ Estas cookies **son tu sesión iniciada**. Trátalas como contraseñas: nunca las pegues en chats, issues o capturas de pantalla.

**5. Indica al connector qué obtener** en `~/.openwiki/connectors/bilibili/config.json`:

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos`: ID BV o URL completas de vídeos — exactamente los vídeos que quieras.
- `mids`: ID de autores; el connector expande las subidas recientes de cada autor (hasta `maxItemsPerMid`).
- `includeAiSummary`: obtiene la conclusión de IA propia de Bilibili cuando está disponible (requiere sesión iniciada).

**6. Ejecútalo.**

```bash
openwiki ingest bilibili
```

Cada vídeo se convierte en una página Markdown en tu wiki personal: título, URL, autor, fecha de publicación, descripción, resumen de IA y subtítulos con marcas de tiempo (`[mm:ss] text`, los vídeos de varias partes se dividen por parte), además de un informe de ejecución `bilibili-results.json`. Sin cookies la ejecución también termina con éxito y avisa de que los subtítulos requieren sesión iniciada; nunca falla en silencio.

### Compilación y ejecución

```bash
pnpm install
pnpm run build          # compiles dist/ and embeds the model catalog
node dist/cli/cli.js --init
```

Enlázalo como tu comando `openwiki` si quieres que sustituya la instalación global del proyecto original.

---

## Français

### Ce qu'est ce fork

Fork de **langchain-ai/openwiki v0.9.0** (MIT). Le projet amont génère et maintient un wiki du dépôt (`openwiki/`) ainsi qu'un wiki de connaissances personnel (`~/.openwiki/wiki`) avec des affirmations étayées par des preuves. better openwiki conserve **chacune de ces fonctionnalités** et retire du poids, les exigences de comptes étrangers et les interfaces mortes. Rien de ce qui fonctionnait en amont n'a été supprimé.

**Nommage :** le dépôt et le paquet npm s'appellent `better-openwiki` ; **toutes les commandes restent exactement celles du projet amont** (`openwiki …`, mêmes options, même nom de serveur MCP). Aucun préfixe `better` dans toute la CLI. Il s'installe aussi nativement comme **plugin Pi** (champ `pi` dans package.json : extension + skills), p. ex. `pi install npm:better-openwiki`.

### Ce qui a changé, où et pourquoi

| Changement                                           | Où                                                                                                                                       | Pourquoi                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Moteur de modèle unique : seul `ChatOpenAI` subsiste | `src/agent/index.ts` (`createModel`), `src/config/constants.ts`                                                                          | Le projet amont livrait 5 SDK de fournisseurs (Anthropic, Google, Bedrock, Vertex, OpenRouter) pour des protocoles/authentifications que vous n'utilisez jamais. Chaque provider parle désormais HTTP compatible OpenAI via un seul moteur ; Anthropic/Gemini subsistent comme préréglages officiels d'endpoints compatibles.                     |
| catalog de modèles figé issu de models.dev           | `src/config/models-catalog.json`, `scripts/sync-models.mjs`                                                                              | 288 providers / ~7.5k modèles, filtrés aux modèles de texte avec appel d'outils, intégrés à la compilation. Les utilisateurs finaux ne le téléchargent jamais à l'exécution ; les mainteneurs le rafraîchissent avec `pnpm sync:models`.                                                                                                          |
| Préréglages de provider chinois                      | catalog + menus de configuration                                                                                                         | DeepSeek, Alibaba Bailian, Moonshot/Kimi, Z.ai, SiliconFlow, Volcengine, MiniMax, Qianfan, Tencent Hunyuan, Ollama — chacun avec sa propre variable d'environnement de clé API, si bien changer de préréglage n'écrase jamais une autre clé.                                                                                                      |
| Une seule entrée personnalisée, toujours en dernier  | préréglage `openai-compatible`                                                                                                           | Votre propre passerelle : URL de base + clé API + ID de modèle en texte libre. Aucun autre chemin « personnalisé » n'existe.                                                                                                                                                                                                                      |
| Flux `/provider` et `/model` repensé                 | `src/cli/components/chat.tsx`, `src/cli/app/app.tsx`                                                                                     | `/provider` ne stocke qu'une clé (Esc n'écrit rien) ; `/model` liste les modèles groupés par les providers pour lesquels vous avez réellement une clé, puis enchaîne le menu d'effort de raisonnement. Écrire n'importe quel modèle persiste toujours un provider utilisable : l'en-tête n'affiche donc jamais `No` après un ID de modèle manuel. |
| Langue de sortie par défaut configurable             | `OPENWIKI_LANGUAGE` dans `~/.openwiki/.env`, `src/agent/utils.ts`                                                                        | Priorité : option `--language` (cette exécution uniquement) > dernier enregistrement de mise à jour du dépôt > env > `en`. L'option n'écrit jamais la configuration ; c'est à vous de modifier les valeurs par défaut permanentes.                                                                                                                |
| Télémétrie entièrement supprimée                     | `src/telemetry/` réduit à la taxonomie d'erreurs                                                                                         | Le projet amont envoyait un événement PostHog par exécution. Ce fork n'envoie rien, jamais. Les utilitaires de classification d'erreurs ont été conservés car la CLI les utilise.                                                                                                                                                                 |
| LangSmith supprimé de fond en comble                 | répertoire du connector, étape de configuration, saisie masquée de la clé, clés d'environnement `LANGSMITH_*`/`LANGCHAIN_*`, diagnostics | Un SaaS d'observabilité étranger optionnel ajoutait une étape de configuration et des écritures d'env pour un service que vous n'utilisez pas. Les paquets moteur `@langchain/*` restent : ce sont l'environnement d'exécution de l'agent, pas LangSmith.                                                                                         |
| connector Bilibili (nouveau)                         | `src/connectors/sources/bilibili.ts`                                                                                                     | Source de vidéos pour le wiki personnel : métadonnées anonymement, sous-titres + résumé IA une fois connecté. TypeScript pur, requêtes signées WBI, aucune CLI externe ni MCP. Voir le guide détaillé ci-dessous.                                                                                                                                 |
| TUI plein écran avec défilement                      | `src/cli/cli.tsx`, `src/cli/components/scroll-shell.tsx`                                                                                 | Mode écran alternatif via `fullscreen-ink` + `ink-scroll-view` (0.5 MB au total), défilement à la molette, restauration de l'écran résistante aux plantages.                                                                                                                                                                                      |
| Logo en art de blocs                                 | `src/cli/components/header.tsx`                                                                                                          | Bannière `OPEN WIKI` en ombre ANSI, masquée automatiquement sur les terminaux étroits.                                                                                                                                                                                                                                                            |

### Taille

Installation globale du projet amont : **356 MB**. Dépendances de production de ce fork : **180 MB** (+4 MB de sortie de build) — **176 MB économisés**, mesurés en installant uniquement les dépendances de production dans un répertoire propre. `better-sqlite3` (11 MB) est conservé : le saver de checkpoints de LangGraph l'exige et le `node:sqlite` intégré de Node ne peut pas remplacer ce paquet sans une réécriture.

### Connector Bilibili — pas à pas

Le connector réalise l'ingest des vidéos Bilibili dans votre wiki personnel. L'accès anonyme récupère les titres, les auteurs des mises en ligne, les descriptions et les dates de publication. **Les sous-titres et le résumé IA nécessitent votre session de connexion**, car Bilibili ne sert les URL de sous-titres qu'aux utilisateurs connectés.

**1. Connectez-vous avec votre navigateur.** Ouvrez <https://www.bilibili.com> dans Chromium/Chrome et connectez-vous (le code QR de l'application mobile convient).

**2. Ouvrez DevTools.** Appuyez sur `F12` (ou `Ctrl+Shift+I`), puis allez dans **Application → Storage → Cookies → `https://www.bilibili.com`**.

**3. Copiez trois valeurs de cookie.** Dans le tableau des cookies, repérez et copiez la colonne _Value_ de :

| Cookie       | Variable d'environnement       |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA` est HttpOnly : `document.cookie` dans la console ne le montrera **pas** — le panneau Application, si.

**4. Placez-les dans `~/.openwiki/.env`** (le fichier est créé avec le mode 0600) :

```bash
OPENWIKI_BILIBILI_SESSDATA="paste-value-here"
OPENWIKI_BILIBILI_BILI_JCT="paste-value-here"
OPENWIKI_BILIBILI_DEDEUSERID="paste-value-here"
```

⚠️ Ces cookies **sont votre session de connexion**. Traitez-les comme des mots de passe : ne les collez jamais dans des chats, des issues ou des captures d'écran.

**5. Indiquez au connector quoi récupérer** dans `~/.openwiki/connectors/bilibili/config.json` :

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos` : ID BV ou URL complètes de vidéos — exactement les vidéos que vous voulez.
- `mids` : identifiants des auteurs ; le connector développe les mises en ligne récentes de chaque auteur (jusqu'à `maxItemsPerMid`).
- `includeAiSummary` : récupère la conclusion IA propre à Bilibili lorsqu'elle est disponible (connexion requise).

**6. Lancez-le.**

```bash
openwiki ingest bilibili
```

Chaque vidéo devient une page Markdown dans votre wiki personnel : titre, URL, auteur, date de publication, description, résumé IA et sous-titres horodatés (`[mm:ss] text`, les vidéos en plusieurs parties sont découpées par partie), plus un rapport d'exécution `bilibili-results.json`. Sans cookies, l'exécution réussit quand même et avertit que les sous-titres nécessitent une connexion — elle n'échoue jamais silencieusement.

### Compilation et exécution

```bash
pnpm install
pnpm run build          # compiles dist/ and embeds the model catalog
node dist/cli/cli.js --init
```

Liez-le comme commande `openwiki` si vous voulez qu'il remplace l'installation globale du projet amont.

---

## Deutsch

### Was dieser Fork ist

Geforkt von **langchain-ai/openwiki v0.9.0** (MIT). Upstream erzeugt und pflegt ein Repository-Wiki (`openwiki/`) sowie ein persönliches Wissens-Wiki (`~/.openwiki/wiki`) mit belegten Aussagen. better openwiki behält **jede einzelne dieser Funktionen** und entfernt Gewicht, die Notwendigkeit ausländischer Konten und tote Oberflächen. Nichts, was Upstream funktionierte, wurde gestrichen.

**Namensgebung:** Repository und npm-Paket heißen `better-openwiki`; **alle Befehle bleiben exakt wie Upstream** (`openwiki …`, gleiche Flags, gleicher MCP-Servername). Nirgendwo in der CLI ein `better`-Präfix. Es lässt sich zudem nativ als **Pi-Plugin** installieren (`pi`-Feld in package.json: Extension + Skills), z. B. `pi install npm:better-openwiki`.

### Was geändert wurde, wo und warum

| Änderung                                            | Ort                                                                                                                | Grund                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eine einzige Modell-Engine: nur `ChatOpenAI` bleibt | `src/agent/index.ts` (`createModel`), `src/config/constants.ts`                                                    | Upstream lieferte 5 Anbieter-SDKs (Anthropic, Google, Bedrock, Vertex, OpenRouter) für Protokolle/Authentifizierung, die Sie nie verwenden. Jeder Provider spricht nun über eine Engine OpenAI-kompatibles HTTP; Anthropic/Gemini bleiben als offizielle Presets für kompatible Endpunkte erhalten.                                                       |
| Eingefrorener Catalog der Modelle von models.dev    | `src/config/models-catalog.json`, `scripts/sync-models.mjs`                                                        | 288 Provider / ~7.5k Modelle, gefiltert auf Textmodelle mit Tool-Calling, zur Build-Zeit eingebettet. Endanwender laden ihn nie zur Laufzeit; Maintainer aktualisieren mit `pnpm sync:models`.                                                                                                                                                            |
| Chinesische Provider-Presets                        | Catalog + Setup-Menüs                                                                                              | DeepSeek, Alibaba Bailian, Moonshot/Kimi, Z.ai, SiliconFlow, Volcengine, MiniMax, Qianfan, Tencent Hunyuan, Ollama — jeder mit eigener API-Key-Umgebungsvariable, sodass ein Preset-Wechsel nie einen anderen Key überschreibt.                                                                                                                           |
| Ein einziger Custom-Eintrag, immer zuletzt          | Preset `openai-compatible`                                                                                         | Ihr eigenes Gateway: Base-URL + API-Key + frei eingegebene Modell-ID. Weitere „Custom“-Pfade existieren nicht.                                                                                                                                                                                                                                            |
| Überarbeiteter Ablauf von `/provider` und `/model`  | `src/cli/components/chat.tsx`, `src/cli/app/app.tsx`                                                               | `/provider` speichert nur einen Key (Esc schreibt nichts); `/model` listet Modelle gruppiert nach den Providern, für die Sie tatsächlich Keys haben, und verkettet dann das Reasoning-Effort-Menü. Das Eintragen eines beliebigen Modells speichert immer einen nutzbaren Provider, sodass die Kopfzeile nach einer manuellen Modell-ID nie `No` anzeigt. |
| Konfigurierbare Standard-Ausgabesprache             | `OPENWIKI_LANGUAGE` in `~/.openwiki/.env`, `src/agent/utils.ts`                                                    | Vorrang: `--language`-Flag (nur dieser Lauf) > letzter Update-Eintrag des Repos > env > `en`. Das Flag schreibt nie Konfiguration; dauerhafte Defaults bearbeiten Sie selbst.                                                                                                                                                                             |
| Telemetrie vollständig entfernt                     | `src/telemetry/` reduziert auf Fehler-Taxonomie                                                                    | Upstream sendete pro Lauf ein PostHog-Event. Dieser Fork sendet niemals etwas. Helfer zur Fehlerklassifizierung wurden behalten, weil die CLI sie verwendet.                                                                                                                                                                                              |
| LangSmith mit Stumpf und Stiel entfernt             | Connector-Verzeichnis, Setup-Schritt, maskierte Key-Eingabe, `LANGSMITH_*`/`LANGCHAIN_*`-env-Schlüssel, Diagnostik | Ein optionaler ausländischer Observability-SaaS fügte einen Setup-Schritt und env-Schreibvorgänge für einen Dienst hinzu, den Sie nicht nutzen. Die `@langchain/*`-Engine-Pakete bleiben — sie sind die Agent-Runtime, nicht LangSmith.                                                                                                                   |
| Bilibili-Connector (neu)                            | `src/connectors/sources/bilibili.ts`                                                                               | Personal-Wiki-Quelle für Videos: Metadaten anonym, Untertitel + AI-Zusammenfassung bei Anmeldung. Reines TypeScript, WBI-signierte Anfragen, kein externes CLI oder MCP. Siehe die detaillierte Anleitung unten.                                                                                                                                          |
| Vollbild-TUI mit Scrollen                           | `src/cli/cli.tsx`, `src/cli/components/scroll-shell.tsx`                                                           | Alternate-Screen-Modus über `fullscreen-ink` + `ink-scroll-view` (zusammen 0.5 MB), Mausrad-Scrollen, absturzsichere Bildschirm-Wiederherstellung.                                                                                                                                                                                                        |
| Block-Art-Logo                                      | `src/cli/components/header.tsx`                                                                                    | ANSI-shadow-Banner `OPEN WIKI`, auf schmalen Terminals automatisch ausgeblendet.                                                                                                                                                                                                                                                                          |

### Größe

Globale Upstream-Installation: **356 MB**. Produktionsabhängigkeiten dieses Forks: **180 MB** (+4 MB Build-Ausgabe) — **176 MB gespart**, gemessen durch Installation ausschließlich der Produktionsabhängigkeiten in ein leeres Verzeichnis. `better-sqlite3` (11 MB) bleibt: Der LangGraph-Checkpoint-Saver benötigt es, und Nodes eingebautes `node:sqlite` kann dieses Paket ohne einen Rewrite nicht ersetzen.

### Bilibili-Connector — Schritt für Schritt

Der Connector nimmt Bilibili-Videos per ingest in Ihr persönliches Wiki auf. Anonymer Zugriff holt Titel, Uploader, Beschreibungen und Veröffentlichungsdaten. **Untertitel und die AI-Zusammenfassung erfordern Ihre Login-Session**, denn Bilibili liefert Untertitel-URLs nur an angemeldete Nutzer.

**1. Melden Sie sich im Browser an.** Öffnen Sie <https://www.bilibili.com> in Chromium/Chrome und melden Sie sich an (QR-Code aus der mobilen App genügt).

**2. Öffnen Sie DevTools.** Drücken Sie `F12` (oder `Ctrl+Shift+I`), gehen Sie zu **Application → Storage → Cookies → `https://www.bilibili.com`**.

**3. Kopieren Sie drei Cookie-Werte.** Suchen Sie in der Cookie-Tabelle die folgenden Zeilen und kopieren Sie die Spalte _Value_:

| Cookie       | Umgebungsvariable              |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA` ist HttpOnly, daher zeigt `document.cookie` in der Konsole es **nicht** an — das Application-Panel schon.

**4. Tragen Sie sie in `~/.openwiki/.env` ein** (die Datei wird mit Modus 0600 erstellt):

```bash
OPENWIKI_BILIBILI_SESSDATA="paste-value-here"
OPENWIKI_BILIBILI_BILI_JCT="paste-value-here"
OPENWIKI_BILIBILI_DEDEUSERID="paste-value-here"
```

⚠️ Diese Cookies **sind Ihre Login-Session**. Behandeln Sie sie wie Passwörter: Fügen Sie sie nie in Chats, Issues oder Screenshots ein.

**5. Sagen Sie dem Connector, was er abrufen soll** in `~/.openwiki/connectors/bilibili/config.json`:

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos`: BV-IDs oder vollständige Video-URLs — genau die Videos, die Sie wollen.
- `mids`: Uploader-IDs; der Connector erweitert die neuesten Uploads jedes Uploaders (bis zu `maxItemsPerMid`).
- `includeAiSummary`: holt Bilibilis eigenes AI-Fazit, sofern verfügbar (Anmeldung erforderlich).

**6. Führen Sie es aus.**

```bash
openwiki ingest bilibili
```

Jedes Video wird zu einer Markdown-Seite in Ihrem persönlichen Wiki: Titel, URL, Uploader, Veröffentlichungszeit, Beschreibung, AI-Zusammenfassung und Untertitel mit Zeitstempeln (`[mm:ss] text`, mehrteilige Videos pro Teil aufgeteilt), dazu ein Laufbericht `bilibili-results.json`. Ohne Cookies gelingt der Lauf trotzdem und warnt, dass Untertitel eine Anmeldung erfordern — er schlägt nie stillschweigend fehl.

### Kompilieren & Ausführen

```bash
pnpm install
pnpm run build          # compiles dist/ and embeds the model catalog
node dist/cli/cli.js --init
```

Verlinken Sie es als Ihren `openwiki`-Befehl, wenn es die globale Upstream-Installation ersetzen soll.

---

## Русский

### Что это за fork

Fork от **langchain-ai/openwiki v0.9.0** (MIT). Upstream генерирует и поддерживает wiki репозитория (`openwiki/`) и личную wiki знаний (`~/.openwiki/wiki`) с утверждениями, подкреплёнными доказательствами. better openwiki сохраняет **все эти функции** и убирает лишний вес, обязательные зарубежные аккаунты и мёртвые элементы интерфейса. Ничего, что работало в upstream, не удалено.

**Именование:** репозиторий и npm-пакет называются `better-openwiki`; **все команды остаются точно такими же, как в upstream** (`openwiki …`, те же флаги, то же имя MCP-сервера). Никакого префикса `better` нигде в CLI. Он также нативно устанавливается как **Pi-плагин** (поле `pi` в package.json: extension + skills), например `pi install npm:better-openwiki`.

### Что изменено, где и почему

| Изменение                                           | Где                                                                                                         | Почему                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Единый движок моделей: остаётся только `ChatOpenAI` | `src/agent/index.ts` (`createModel`), `src/config/constants.ts`                                             | Upstream поставлял 5 SDK производителей (Anthropic, Google, Bedrock, Vertex, OpenRouter) для протоколов/авторизации, которые вы никогда не используете. Теперь каждый provider говорит по OpenAI-совместимому HTTP через один движок; Anthropic/Gemini сохраняются как официальные пресеты совместимых endpoint.                               |
| Замороженный catalog моделей с models.dev           | `src/config/models-catalog.json`, `scripts/sync-models.mjs`                                                 | 288 provider / ~7.5k моделей, отфильтрованы до текстовых моделей с tool-calling, встроены на этапе сборки. Конечные пользователи никогда не загружают его во время выполнения; мейнтейнеры обновляют через `pnpm sync:models`.                                                                                                                 |
| Пресеты китайских provider                          | catalog + меню setup                                                                                        | DeepSeek, Alibaba Bailian, Moonshot/Kimi, Z.ai, SiliconFlow, Volcengine, MiniMax, Qianfan, Tencent Hunyuan, Ollama — у каждого своя переменная окружения для API-ключа, поэтому переключение пресетов никогда не перезаписывает чужой ключ.                                                                                                    |
| Единственная запись custom, всегда последняя        | пресет `openai-compatible`                                                                                  | Ваш собственный шлюз: base URL + API-ключ + ID модели произвольным текстом. Других путей «custom» не существует.                                                                                                                                                                                                                               |
| Переработанный порядок `/provider` и `/model`       | `src/cli/components/chat.tsx`, `src/cli/app/app.tsx`                                                        | `/provider` сохраняет только ключ (Esc ничего не записывает); `/model` перечисляет модели, сгруппированные по provider, для которых у вас действительно есть ключи, затем подключает меню reasoning-effort. Запись любой модели всегда сохраняет рабочий provider, поэтому заголовок никогда не показывает `No` после ручного ввода ID модели. |
| Настраиваемый язык вывода по умолчанию              | `OPENWIKI_LANGUAGE` в `~/.openwiki/.env`, `src/agent/utils.ts`                                              | Приоритет: флаг `--language` (только этот запуск) > запись последнего обновления репозитория > env > `en`. Флаг никогда не записывает конфигурацию; постоянные значения по умолчанию вы редактируете сами.                                                                                                                                     |
| Телеметрия удалена полностью                        | `src/telemetry/` сведена к таксономии ошибок                                                                | Upstream отправлял событие PostHog при каждом запуске. Этот fork не отправляет ничего и никогда. Вспомогательные функции классификации ошибок сохранены, так как их использует CLI.                                                                                                                                                            |
| LangSmith удалён с корнем                           | каталог connector, шаг setup, ввод ключа с маской, ключи окружения `LANGSMITH_*`/`LANGCHAIN_*`, диагностика | Необязательный зарубежный SaaS для observability добавлял шаг setup и записи в env для сервиса, которым вы не пользуетесь. Пакеты движка `@langchain/*` остаются — это runtime агента, а не LangSmith.                                                                                                                                         |
| Bilibili connector (новый)                          | `src/connectors/sources/bilibili.ts`                                                                        | Источник видео для личного wiki: метаданные анонимно, субтитры + AI-сводка при входе. Чистый TypeScript, запросы с WBI-подписью, без внешних CLI или MCP. Подробное руководство ниже.                                                                                                                                                          |
| Полноэкранный TUI с прокруткой                      | `src/cli/cli.tsx`, `src/cli/components/scroll-shell.tsx`                                                    | Режим alternate-screen через `fullscreen-ink` + `ink-scroll-view` (0.5 MB вместе), прокрутка колесом мыши, восстановление экрана после сбоя.                                                                                                                                                                                                   |
| Логотип в стиле block-art                           | `src/cli/components/header.tsx`                                                                             | Баннер `OPEN WIKI` в стиле ANSI-shadow, автоматически скрывается на узких терминалах.                                                                                                                                                                                                                                                          |

### Размер

Глобальная установка upstream: **356 MB**. Production-зависимости этого fork: **180 MB** (+4 MB результатов сборки) — **сэкономлено 176 MB**, измерено установкой только production-зависимостей в чистый каталог. `better-sqlite3` (11 MB) остаётся: checkpoint saver LangGraph требует его, а встроенный в Node `node:sqlite` не может заменить этот пакет без переписывания.

### Bilibili connector — шаг за шагом

Connector выполняет ingest видео Bilibili в ваше личное wiki. Анонимный доступ получает названия, авторов, описания и даты публикации. **Субтитры и AI-сводка требуют вашей сессии входа**, потому что Bilibili выдаёт URL субтитров только вошедшим пользователям.

**1. Войдите через браузер.** Откройте <https://www.bilibili.com> в Chromium/Chrome и войдите (QR-код из мобильного приложения подойдёт).

**2. Откройте DevTools.** Нажмите `F12` (или `Ctrl+Shift+I`), перейдите в **Application → Storage → Cookies → `https://www.bilibili.com`**.

**3. Скопируйте три значения cookie.** В таблице cookie найдите и скопируйте столбец _Value_ для:

| Cookie       | Переменная окружения           |
| ------------ | ------------------------------ |
| `SESSDATA`   | `OPENWIKI_BILIBILI_SESSDATA`   |
| `bili_jct`   | `OPENWIKI_BILIBILI_BILI_JCT`   |
| `DedeUserID` | `OPENWIKI_BILIBILI_DEDEUSERID` |

`SESSDATA` имеет флаг HttpOnly, поэтому `document.cookie` в консоли его **не** покажет — а панель Application покажет.

**4. Поместите их в `~/.openwiki/.env`** (файл создаётся с правами 0600):

```bash
OPENWIKI_BILIBILI_SESSDATA="paste-value-here"
OPENWIKI_BILIBILI_BILI_JCT="paste-value-here"
OPENWIKI_BILIBILI_DEDEUSERID="paste-value-here"
```

⚠️ Эти cookie **и есть ваша сессия входа**. Обращайтесь с ними как с паролями: никогда не вставляйте их в чаты, issues или скриншоты.

**5. Укажите connector, что загружать** в `~/.openwiki/connectors/bilibili/config.json`:

```json
{
  "enabled": true,
  "videos": ["BV1JCWY6xEZc"],
  "mids": [],
  "maxItemsPerMid": 10,
  "maxItemsPerQuery": 5,
  "queries": ["rust tutorial"],
  "includeAiSummary": true,
  "subtitleLanguages": ["zh-CN", "zh-Hans", "ai-zh", "en"]
}
```

- `videos`: BV ID или полные URL видео — именно те видео, которые вам нужны.
- `mids`: ID авторов; connector разворачивает недавние загрузки каждого автора (до `maxItemsPerMid`).
- `includeAiSummary`: получает собственное AI-заключение Bilibili, если доступно (требуется вход).

**6. Запустите.**

```bash
openwiki ingest bilibili
```

Каждое видео становится одной страницей Markdown в вашем личном wiki: название, URL, автор, время публикации, описание, AI-сводка и субтитры с таймкодами (`[mm:ss] text`, многосерийные видео разбиваются по частям), плюс отчёт о запуске `bilibili-results.json`. Без cookie запуск всё равно завершается успешно и предупреждает, что для субтитров нужен вход — он никогда не завершается с ошибкой молча.

### Сборка и запуск

```bash
pnpm install
pnpm run build          # compiles dist/ and embeds the model catalog
node dist/cli/cli.js --init
```

Подключите его как вашу команду `openwiki`, если хотите заменить глобальную установку upstream.

---

## Upstream documentation (verbatim, English)

The original `langchain-ai/openwiki` README, unchanged:<!-- markdownlint-disable MD033 MD041 -->

<div align="center">

<img alt="OpenWiki" src="./static/openwiki-lockup.png" width="620">

### A living wiki for your code, your agents, and you.

[![npm version](https://img.shields.io/npm/v/openwiki.svg?style=flat&labelColor=030710&color=1A6FB5)](https://www.npmjs.com/package/openwiki)
[![downloads](https://img.shields.io/npm/dm/openwiki.svg?style=flat&labelColor=030710&color=1A6FB5)](https://www.npmjs.com/package/openwiki)
[![Node](https://img.shields.io/node/v/openwiki.svg?style=flat&labelColor=030710&color=1A6FB5)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-1A6FB5.svg?style=flat&labelColor=030710)](./LICENSE)
[![Built with Deep Agents](https://img.shields.io/badge/built%20with-DeepAgents-1A6FB5.svg?style=flat&labelColor=030710)](https://github.com/langchain-ai/deepagentsjs)

<a href="https://trendshift.io/repositories/70339?utm_source=trendshift-badge&amp;utm_medium=badge&amp;utm_campaign=badge-trendshift-70339" target="_blank" rel="noopener noreferrer"><img src="https://trendshift.io/api/badge/trendshift/repositories/70339/daily" alt="langchain-ai%2Fopenwiki | Trendshift" width="250" height="55"/></a>

</div>

OpenWiki turns your codebase and knowledge sources into a linked Markdown wiki that you own. Your coding agent can use it to understand a repository, answer questions, and find context across related projects. You can read the same pages or explore them as an interactive graph.

For repository wikis, OpenWiki tracks facts back to source evidence so updates can focus on what changed. Start inside your coding agent, or use the standalone CLI for repository docs, personal knowledge, and scheduled updates.

[Get started](#quick-start) · [Search and link wikis](#search-your-wiki) · [Explore](#explore-your-wiki) · [Standalone CLI](#run-openwiki-directly) · [Command reference](#command-reference)

## 🎉 What's new

- **Linked wiki workspaces:** group related repositories with `openwiki link`, search across their wikis, and read relevant sections through MCP. [See how it works →](#create-wiki-workspaces)
- **More coding-agent integrations:** Oh My Pi, Antigravity, IBM Bob / Bob Shell, and Kiro join Codex, Claude Code, OpenCode, GitHub Copilot and Cursor. [Connect your agent →](#coding-agent-integrations)
- **Parallel page workers:** native CLI runs can now document multiple pages concurrently while saving progress page by page and adapting to provider rate limits. [Configure concurrency →](#parallel-page-workers)
- **Resumable updates and grounded Claims:** completed pages survive interruptions, and versioned source evidence identifies facts that need attention. [Explore the architecture →](#how-it-works)

Portable [OKF v0.2 output](#open-knowledge-format-okf-v02) and [publishable visualizers](#explore-your-wiki) are also available.

## Quick start

The easiest way to get started is inside the coding agent you already use. OpenWiki uses that agent's authenticated model session and repository tools, so there is no separate model provider to configure.

### 1. Install OpenWiki

You'll need [Node.js 22.22.0 or newer](https://nodejs.org).

```sh
npm install -g openwiki
```

If you use Pi, install the package through Pi in step 2 instead; a separate
global OpenWiki installation is not required.

<a id="coding-agent-integrations"></a>

### 2. Connect your coding agent

Choose the integration for your agent:

| Coding agent        | Install                                     |
| ------------------- | ------------------------------------------- |
| Codex               | `openwiki integrations install codex`       |
| Claude Code         | `openwiki integrations install claude`      |
| OpenCode            | `openwiki integrations install opencode`    |
| Cursor              | `openwiki integrations install cursor`      |
| IBM Bob / Bob Shell | `openwiki integrations install bob`         |
| Kiro                | `openwiki integrations install kiro`        |
| Oh My Pi            | `openwiki integrations install omp`         |
| Antigravity         | `openwiki integrations install antigravity` |
| GitHub Copilot CLI  | `openwiki integrations install copilot`     |
| Pi                  | `pi install npm:openwiki`                   |

### 3. Create your wiki

Restart your coding agent, open a repository, and ask:

```text
Initialize this repository's OpenWiki from the current source and tests.
```

Your agent researches the repository and writes a linked wiki in `openwiki/`. OpenWiki tracks its source evidence and saves progress as each page completes.

<div align="center">
  <img alt="Codex initializes an OpenWiki for a repository." src="./static/openwiki-codex.gif" width="880">
</div>

Once your wiki is ready, [ask questions](#search-your-wiki), [link related repositories](#create-wiki-workspaces), or [explore it visually](#explore-your-wiki).

<details>
<summary><b>Installation scope, host-specific paths, and removal</b></summary>

All integrations install at user level by default, so one installation works from any Git repository. Use `openwiki integrations list` to inspect installation status or `openwiki integrations uninstall <host>` to remove an integration safely. Add `--project [path]` to `list`, `install`, or `uninstall` for repository-scoped state; project paths resolve to their Git repository root.

Host-specific locations and notes:

- OpenCode uses `~/.config/opencode`.
- IBM Bob / Bob Shell uses `~/.agents/skills` and `~/.bob/settings/mcp.json` at user scope; `.agents/skills` and `.bob/mcp.json` at the project.
- Kiro uses `~/.kiro/skills` and `~/.kiro/settings/mcp.json`.
- Oh My Pi uses `~/.omp/agent` at user scope (the default profile). Use `--project` for named profiles or a relocated `PI_CODING_AGENT_DIR`.
- Antigravity uses `~/.gemini/antigravity-cli/skills` and `~/.gemini/config/mcp_config.json`.
- GitHub Copilot CLI uses `~/.copilot/skills` and `~/.copilot/mcp-config.json` at user scope; `.github/skills` and `.github/mcp.json` at the project.
- Pi is separate from Oh My Pi. Pi loads OpenWiki's skill, four read-only retrieval tools, and six lifecycle tools from the npm package; use `pi install --local npm:openwiki` for a project-local install. Its extension starts the package's own CLI through Node, so `openwiki` need not be on `PATH`. Pi is not a target of `openwiki integrations install`.

On Windows, install with a Node.js package manager (`npm install -g openwiki` or `pnpm add -g openwiki`). Installing with `bun` can fall back to compiling the `better-sqlite3` native dependency, which needs Visual Studio Build Tools with the Desktop development with C++ workload.

</details>

<details>
<summary><b>What the coding-agent integration supports</b></summary>

Host-driven runs currently support repository code wikis, not personal brains. They use repository source and tests; connector-sourced context, including LangSmith, is not yet supported.

The coding agent investigates the repository, plans the wiki, and writes each assigned page sequentially with its native repository tools. OpenWiki owns the durable queue, Claims validation and persistence, source-drift handling, and deterministic finalization of Claims, indexes, provenance, setup files, and metadata.

The MCP generation lifecycle is `openwiki_begin → openwiki_submit_plan → openwiki_next_page → openwiki_submit_page → … → openwiki_finish`, with optional on-demand `openwiki_inspect_page_claims`. The host submits only sparse Claim decisions for each page: OpenWiki retains current unaffected Claims, applies explicit confirmations, revisions, additions, or retractions, and refuses to finish until the final state is durable.

Contributors adding another coding agent should follow [Adding a coding-agent integration](CONTRIBUTING.md#adding-a-coding-agent-integration).

</details>

## Search your wiki

Ask your agent to look up a question in the wiki:

```text
Search this repository's OpenWiki for how retry handling works, then read the
relevant sections.
```

`openwiki_search` finds compact, ranked results; `openwiki_read` retrieves the complete sections your agent selects. Agents are guided to use retrieval for concrete questions, read relevant sections, and stop once grounded. It is optional context, not a routine step at the start of every task.

These tools are local, read-only, and model-free: they do not start a generation run or make their own model calls. `openwiki_list_workspaces` and `openwiki_list_wikis` provide discovery when repositories are linked.

## Create wiki workspaces

A service often spans several repositories: a control plane, a data plane, and infrastructure. Use `openwiki link` to group their existing wikis into a named workspace. Your agent can then search across the whole service and read relevant sections from any member wiki.

<div align="center">
  <img alt="OpenWiki link groups control plane, data plane, and infrastructure wikis into one workspace, with search across all member wikis and reads of selected sections." src="./static/openwiki-link.png" width="1000">
</div>

Start the workspace manager from a directory such as `~/dev`:

```sh
cd ~/dev
openwiki link
```

Create a workspace such as `Payments`, then select the repositories to include. They keep their own wikis, can belong to more than one workspace, and do not need to share a parent directory.

<details>
<summary><b>Finding repositories and choosing a search workspace</b></summary>

The finder streams Git repositories below the editable path, starting at the launch directory. Extend the path to narrow results, or Backspace toward `~` to broaden and rescan from the nearest existing directory. Each repository appears once by path: `○` marks an available OpenWiki repository and becomes `●` when selected. Repositories without OpenWiki documentation are dimmed. Selections remain pinned above the changing results and also remain in the finder.

From an OpenWiki source checkout, run the manager with `pnpm run dev link ~/dev`. The registry is stored privately under `~/.openwiki` (or `OPENWIKI_CONFIG_DIR`).

Search chooses its scope as follows:

1. A wiki in no workspace searches itself.
2. A wiki in one workspace searches that workspace automatically.
3. A wiki in multiple workspaces uses its active workspace.
4. If it belongs to multiple workspaces without an active selection, search returns `workspace_required` and the agent asks which workspace to use.

Set, inspect, or clear a repository's persistent active workspace from anywhere inside that repository:

```sh
openwiki workspace use payments
openwiki workspace current
openwiki workspace clear
```

Agents can call `openwiki_list_workspaces` to discover the current or another wiki's memberships and `openwiki_list_wikis` to inspect a workspace. Workspace search results identify their supplying `wiki`; pass that ID to `openwiki_read` with the result's page and section anchors.

</details>

## Explore your wiki

Turn any wiki into an interactive node graph with a live, side-by-side Markdown reader:

```sh
openwiki visualize
```

<div align="center">
  <img alt="The OpenWiki visualizer: an interactive node graph beside a live Markdown reader." src="./static/visualizer.gif" width="880">
</div>

The graph updates as you edit your wiki.

<details>
<summary><b>Local server options and publishing a static visualizer</b></summary>

This serves `./openwiki` on a local loopback address (`127.0.0.1`, never exposed on the network) and opens your browser to the graph. Edits to the wiki files are picked up automatically while the server runs. Pass a path to visualize a different directory, `--port <port>` to choose the port (it increments on conflict; default `4321`), and `--no-open` to leave the browser alone:

```sh
openwiki visualize openwiki --port 4400 --no-open
```

To publish the visualizer beside generated documentation, export a static directory instead of starting the server:

```sh
openwiki visualize openwiki --export docs/openwiki-visualizer
```

The export contains `index.html`, `client.js`, `client-lib.js`, `styles.css`, and `graph.json`. Its client reads the sibling graph file and does not use live reload, so the directory can be hosted by GitHub Pages, MkDocs, or any other static host. `--export` cannot be combined with `--port` or `--no-open`.

> [!NOTE]
> The page loads its graph, Markdown, and diagram libraries from a public CDN, so an internet connection is required for both local and static viewers.

</details>

## Keep your wiki current

After changing your code, ask your coding agent:

```text
Update this repository's OpenWiki for changes since its last successful run.
```

OpenWiki checks repository changes and the evidence behind existing Claims to decide what needs updating. Clean updates skip model work and leave the wiki content untouched.

### Scheduled updates

Keep it current automatically by adding a scheduled CI job that opens a docs PR whenever the wiki changes:

- **GitHub Actions:** copy [`openwiki-update.yml`](./examples/openwiki-update.yml) into `.github/workflows/openwiki-update.yml`.
- **GitHub Actions with auto-merge:** copy [`openwiki-update-auto-merge.yml`](./examples/openwiki-update-auto-merge.yml) instead, then follow the setup details below.
- **GitLab CI:** copy [`openwiki-update.gitlab-ci.yml`](./examples/openwiki-update.gitlab-ci.yml) into `.gitlab-ci.yml` or include it from your pipeline.
- **Bitbucket Pipelines:** copy [`openwiki-update.bitbucket-pipelines.yml`](./examples/openwiki-update.bitbucket-pipelines.yml) into `bitbucket-pipelines.yml`, then schedule the `openwiki-update` pipeline.

<details>
<summary><b>Auto-merge OpenWiki PRs</b></summary>

<br>

Auto-merge is repository infrastructure rather than an OpenWiki runtime feature. The GitHub Actions example creates a docs-only PR and enables GitHub auto-merge only after OpenWiki finishes successfully; required branch checks and reviews still control when the PR merges. Failed runs can preserve partial documentation in the PR and explicitly disable any pending auto-merge.

Before using the example:

1. Enable **Allow auto-merge** in the repository's pull request settings.
2. Add branch protection or a ruleset for the default branch. Require the checks that should gate generated docs, and decide whether OpenWiki PRs still require human review.
3. Create a fine-grained personal access token or GitHub App token with access only to the target repository and permissions for **Contents: read and write** and **Pull requests: read and write**. Save it as the `OPENWIKI_PR_TOKEN` Actions secret.
4. Copy the example to `.github/workflows/openwiki-update.yml`, choose a pinned OpenWiki version and provider, and add the provider secret.

The dedicated token is intentional: pull requests created with the default `GITHUB_TOKEN` do not start most `pull_request` workflows, so required PR checks may never run. Organization policies may require a GitHub App token instead of a personal access token. Keep the workflow's `add-paths` restricted to generated documentation, pin every action and package version, and do not auto-merge changes to executable workflow files.

</details>

## Run OpenWiki directly

You can also use OpenWiki's own [Deep Agents](https://github.com/langchain-ai/deepagentsjs) documentation agent, including for scheduled runs and personal wikis. After [installing the CLI](#1-install-openwiki), initialize a repository wiki:

```sh
openwiki --init
```

The first run walks you through choosing a provider, credentials, and model, then writes docs to `openwiki/`. OpenWiki supports [fifteen model providers](#model-providers), including hosted models and local OpenAI-compatible endpoints.

Update an existing wiki from repository changes since its last successful run and any stale Claims:

```sh
openwiki --update
```

<details>
<summary><b>Reinitializing a wiki and resuming interrupted runs</b></summary>

Running `openwiki --init` again replaces the existing generated repository wiki and Claims with a brand-new generation while preserving the user-authored `openwiki/INSTRUCTIONS.md` brief. On a persistent checkout, OpenWiki records in-progress repository generation in `openwiki/.run.json`, so rerunning the same command after an interruption resumes the durable page queue. Ephemeral CI runners start fresh after failure unless their workspace is preserved. A setup failure before the new run state is durable restores the previous wiki.

</details>

### Two modes

OpenWiki runs in one of two modes. Bare `openwiki`, `openwiki --init`, and `openwiki --update` default to **code** mode; add the `personal` positional (or `--mode personal`) for the personal brain.

| Mode                 | Documents              | Writes to               | Get started                |
| -------------------- | ---------------------- | ----------------------- | -------------------------- |
| **Code** _(default)_ | The current repository | `openwiki/` in the repo | `openwiki --init`          |
| **Personal**         | Your connected sources | `~/.openwiki/wiki`      | `openwiki personal --init` |

By default the CLI stays open after a run so you can send follow-up messages. Add `-p` / `--print` for a one-shot, non-interactive run that prints the final output and exits. `--init` and `--update` auto-exit on success in an interactive terminal, so the same command works one-shot or interactively.

### Parallel page workers

Native repository `init` and `update` runs can document several pages at once:

```sh
OPENWIKI_PAGE_CONCURRENCY=4 openwiki --update
```

Concurrency defaults to `1` and accepts values from `1` to `8`. Start at `2` to `4` and watch your provider's rate limits. Coding-agent integrations use their host's sequential page lifecycle; this setting controls the native CLI's workers.

<details>
<summary><b>Worker ordering, rate limits, and retries</b></summary>

Each worker owns exactly one page, and completed pages remain durable resume units. The quickstart page is written last so it can link to the pages it routes to. A worker that fails on a provider rate limit lowers the run's concurrency by one for the rest of the run; the page it was writing is restored and picked up by the next update.

LangChain handles transient provider errors. Retry attempts default to `3`, or `5` when `OPENWIKI_PAGE_CONCURRENCY` is above `1`. Override with `OPENWIKI_PROVIDER_RETRY_ATTEMPTS=3` (a positive integer).

With LangSmith tracing on, the planner and each page worker are separate traces, grouped into one LangSmith thread per run. The thread id is the run's id, which a resumed run keeps; set `OPENWIKI_TRACE_THREAD_ID` to choose it yourself, for example from CI so a run's thread can be found from the commit that triggered it.

</details>

<a id="local-state-directory"></a>

<details>
<summary><b>Local state directory</b></summary>

OpenWiki stores local credentials, the personal wiki, connector data, conversation history, and skills under `~/.openwiki` by default. Set `OPENWIKI_CONFIG_DIR` before starting OpenWiki to use a different writable directory, such as a mounted container volume:

```sh
OPENWIKI_CONFIG_DIR=/data/openwiki openwiki personal --init
```

The override selects a separate state directory; OpenWiki does not move or delete an existing `~/.openwiki` directory. Copy any state you want to preserve yourself, and point the variable at a dedicated directory because OpenWiki restricts its permissions for the current user.

</details>

## How it stays yours

Your wiki stays in the repository as plain Markdown you own, with OpenWiki-managed grounding and run metadata versioned alongside it.

- **Agents read it as context.** On each `code` run, OpenWiki maintains an `AGENTS.md` at the repo root, and refreshes `CLAUDE.md` when the repository already has one. Claude Code reads `AGENTS.md` when no `CLAUDE.md` exists, so OpenWiki does not create one. Their managed instructions use selective, progressive `openwiki_search`/`openwiki_read` retrieval for concrete questions when available and use `openwiki/quickstart.md` as the fallback. OpenWiki only rewrites its own `<!-- OPENWIKI:START -->…<!-- OPENWIKI:END -->` block and leaves the rest of each file untouched.
- **Grounding stays with the wiki.** Versioned claim sidecars under `openwiki/.claims/` travel with the Markdown, so the evidence needed to maintain factual pages is inspectable and reviewable.
- **You set the brief.** Repository-specific instructions live in `openwiki/INSTRUCTIONS.md`, a user-authored file OpenWiki reads for scope and priorities but never rewrites during normal runs.
- **No-op runs do not churn docs.** A clean update skips model work and leaves wiki content untouched while refreshing `.last-update.json` to record that the check ran.
- **Local, private config.** Provider choice, keys, and optional LangSmith tracing are saved to `~/.openwiki/.env` on your machine.

## Ignoring paths

Create a `.openwikiignore` file in the repository root to keep generated docs from reading or describing private, generated, or irrelevant paths. The syntax supports comments, blank lines, `*` and `**` globs, directory rules, and `!` negation:

```gitignore
secrets/
*.log
!logs/keep.log
```

When `.openwikiignore` has active rules, OpenWiki filters filesystem discovery and restricts shell execute so ignored paths stay out of the run. This is a read boundary: ignored paths are never read, scanned, or reproduced in the docs. It does not guarantee a topic is never mentioned, since the agent may still infer an ignored area from other allowed evidence such as tests, the README, or commit messages.

## How it works

OpenWiki separates repository research and writing from the bookkeeping that keeps a wiki consistent. Repository pages carry their source evidence, and completed work is saved for future updates.

### OpenWiki architecture

Repository generation follows an ordered queue of independently durable page jobs. Native CLI runs can process eligible pages concurrently; coding-agent integrations consume the queue sequentially. `openwiki/.run.json` checkpoints the active run and its progress. A page advances only after its Markdown, Claims, verification, and `openwiki/.page-manifest.json` entry are durable, preserving completed work and page-specific source baselines across interruptions and future runs.

<div align="center">
  <img alt="OpenWiki resumable generation architecture, from the active page queue through page-level durability and future runs." src="./static/openwiki-architecture.png" width="880">
</div>

### Grounded Claims

OpenWiki tracks the facts behind each repository page as **Grounded Claims**. Each Claim points to versioned source evidence, such as `repo://src/server.ts#L40-L82`. When that evidence changes or disappears, OpenWiki identifies which facts need to be confirmed, rewritten, or retired.

<div align="center">
  <img alt="OpenWiki Claims reconcile code evidence into OKF page-level trust metadata." src="./static/openwiki-okf-claims.png" width="880">
</div>

<details>
<summary><b>How Claims are reconciled and persisted</b></summary>

Claims cover the truths future agents rely on: behavior, responsibilities, architecture, data flow, invariants, failure semantics, configuration, and security boundaries. Each records the evidence version observed when the claim was established, rather than relying only on when a Markdown file was last generated.

Before an update, OpenWiki checks every persisted evidence version, before even deciding whether the repository is a no-op. By default, a stale or unresolved Claim requires work for its owning page even if the planner omits it. A host using `openwiki_submit_plan` may set `deferUnplannedClaimIssues: true` for a focused update; unrelated stale Claim pages remain untouched, and the run metadata remains interrupted so a later full update can reconcile them. The page worker receives only Claims requiring attention; current issue-free Claims are retained deterministically without being repeated through every model turn. The worker explicitly confirms rechecked issue Claims, submits only revisions and additions, and names retractions. Complete current Claims remain available through on-demand inspection for broad rewrites. The Markdown stays clean; structured Claim state lives alongside it under `openwiki/.claims/`.

Page completion is a durability boundary. OpenWiki persists the reconciled Claims, projects verification, synchronizes the sidecar's page version, and proves the complete result before marking that page's job complete. Finalization repeats the whole-run proof before deleting `openwiki/.run.json`.

</details>

Grounded Claims currently apply to repository code wikis and repository evidence. Connector-derived facts, including LangSmith-only observations, are not claimed.

### Open Knowledge Format (OKF v0.2)

OpenWiki emits [Google Open Knowledge Format (OKF) v0.2](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md) bundles in both modes, so your wiki is portable to any OKF-aware tool.

<details>
<summary><b>Front matter, provenance, and verification metadata</b></summary>

- Every concept document carries YAML front matter with a non-empty `type`; all other standard fields are optional.
- New and freshly initialized pages receive `generated: {by, at}`. During updates, any body change, including whitespace, advances the stamp; an unchanged body retains its prior event, and front-matter-only changes do not advance it. The producer is stamped as `openwiki/<version>` (or the coding-agent host), making provenance explicit. The legacy v0.1 `timestamp` field is still tolerated on existing pages.
- Repository pages project their grounded Claims evidence into `sources`; OpenWiki reconciles its deterministically identified entries while preserving independently authored sources.
- Repository pages receive `verified: {by: openwiki/<version>, at: ...}` only after a successful page submission reconciles a non-empty complete Claims set, passes the final evidence recheck, and persists the Claims sidecar. Clean preflight alone never creates or advances verification; human and other process events are preserved.
- The optional v0.2 provenance, trust, and lifecycle families (`sources`, `verified`, `status`, `stale_after`) are validated when present.
- Standard Markdown links between concept documents express their relationships.
- `index.md` and `log.md` are reserved documents rather than concepts. The root index declares `okf_version: "0.2"`.
- Producer-defined extension fields are preserved across updates and migrations.

</details>

### Diagrams

OpenWiki embeds **Mermaid** diagrams wherever they make a concept clearer than prose: sequence diagrams for runtime flows, ER diagrams for data models, state diagrams for lifecycles, and flowcharts for control flow. Diagrams are grounded in the inspected source, added where they add signal, and kept in sync on `--update`. No configuration is required.

<details>
<summary><b>Diagram validation and repair</b></summary>

After each run, OpenWiki validates every `mermaid` fence. A diagram that fails validation is converted in place to a plain `text` fence with a short comment explaining why, so it degrades to readable text instead of a broken block. The next `--update` finds that comment and repairs the diagram, so quality recovers over successive runs.

> [!TIP]
> By default OpenWiki runs a lightweight, zero-dependency check that catches common breakages. For authoritative validation that matches exactly what GitHub renders, install the Mermaid parser wherever you run OpenWiki (for example in your scheduled workflow), and no broken diagram will ship:
>
> ```sh
> npm install mermaid jsdom
> ```

</details>

## Connect your sources

Beyond repository docs, OpenWiki has nine built-in connectors. In `personal` mode, OpenWiki ingests knowledge from the tools you already use, synthesizing them into your local wiki. First-run onboarding offers setup for **Custom MCP, local git repositories, Notion, Gmail, X/Twitter, Web Search, and Hacker News**. Slack is also available with its OAuth app and HTTPS callback configured.

Start a personal wiki with `openwiki personal --init`, then authenticate and ingest sources as needed:

```sh
openwiki auth notion        # run a local browser OAuth flow for a provider
openwiki ingest all         # run every configured source
openwiki ingest web-search  # run one connector's sources
```

<details>
<summary><b>Connector details and OAuth</b></summary>

During an ingestion run, deterministic connector tools write raw data and manifests under `~/.openwiki/connectors/<connector>/raw/`, then source-specific agent runs synthesize the wiki under `~/.openwiki/wiki/`. You can configure the same connector more than once (for example one Web Search source for AI research and another for NBA news); OpenWiki stores them as separate instances like `web-search-1` and `web-search-2`.

- `git-repo` reads configured local repository paths and writes compact manifests.
- `custom-mcp` connects to any configured HTTP or stdio MCP server and permits only explicitly safe, read-only tools.
- `x` uses the X API directly with OAuth user-context credentials for home timeline, user posts, mentions, bookmarks, and list posts.
- `notion` targets the hosted Notion MCP server, so authenticate through Notion OAuth rather than pasting a token.
- `google` uses the Gmail API directly with OAuth user credentials to fetch recent mail.
- `slack` uses Slack's Web API with OAuth user and bot tokens to ingest scoped conversations and search results.
- `web-search` uses Tavily through LangChain and requires `TAVILY_API_KEY`.
- `hackernews` uses the public Hacker News feed and search APIs, with no credentials required.

`openwiki auth <provider>` runs a local browser OAuth flow, saves returned tokens into `~/.openwiki/.env`, creates connector config when possible, and discovers MCP tools for MCP-backed providers. Slack and Gmail require app client credentials to already be set in that file; Notion uses dynamic client registration for hosted MCP; X uses OAuth 2.0 with PKCE. `openwiki auth configure <provider>` and `openwiki auth tools <provider>` are advanced retry commands.

Connector secrets are referenced by env var name and stored in `~/.openwiki/.env`; connector config files never contain raw secret values.

**Slack OAuth tunnel.** `openwiki ngrok start` starts an ngrok tunnel with a random HTTPS forwarding URL, reads ngrok's local inspection API, appends `/callback`, and saves `OPENWIKI_HTTPS_OAUTH_REDIRECT_URI` automatically. Register the printed callback URL in Slack. With a fixed domain, run `openwiki ngrok start https://<your-ngrok-domain>`.

</details>

### LangSmith connector (code mode)

The connectors above feed a `personal` wiki. The **LangSmith** connector instead enriches a `code` wiki: it pulls recent LangSmith traces (tool calls, outcomes, and latency) for the projects you choose through the official LangSmith SDK, so a repository's docs reflect how its code actually behaves at runtime, not just what the source says.

<details>
<summary><b>Configure LangSmith projects, regions, and credentials</b></summary>

Configure it during `openwiki --init` in `code` mode. From the source menu, add LangSmith, pick your workspace region (US, EU, or APAC), and list the projects to document. OpenWiki writes a committed `openwiki/.langsmith.json` that names the workspaces and projects (never the key itself), so every teammate and CI run documents the same set. The API key is read from the environment:

```sh
OPENWIKI_LANGSMITH_API_KEY="<your-langsmith-key>"
```

Locally the setup wizard saves this to `~/.openwiki/.env`. In CI, set it as a repository secret and export it for the run.

> [!NOTE]
> A LangSmith key is workspace- and region-bound. To document projects across more than one workspace, add an entry per workspace, each with its own key named `OPENWIKI_LANGSMITH_API_KEY_2`, `OPENWIKI_LANGSMITH_API_KEY_3`, and so on. The connector only talks to the official US (`api.smith.langchain.com`), EU (`eu.api.smith.langchain.com`), and APAC (`apac.api.smith.langchain.com`) hosts.

</details>

## Model providers

These settings apply when running OpenWiki directly. Coding-agent integrations use the host's authenticated model session.

OpenWiki supports fifteen providers. The onboarding default is OpenAI with `gpt-5.6-terra`. Choose from preset models where available or supply a custom model ID. Provider credentials are stored in `~/.openwiki/.env`.

| Provider                                                     | Credential                              |
| ------------------------------------------------------------ | --------------------------------------- |
| **OpenAI** _(default)_                                       | `OPENAI_API_KEY`                        |
| **OpenAI (ChatGPT login)**                                   | Browser sign-in, uses your ChatGPT plan |
| **Anthropic**                                                | `ANTHROPIC_API_KEY`                     |
| **IBM Bob**                                                  | `BOB_API_KEY`                           |
| **Gemini** (AI Studio)                                       | `GEMINI_API_KEY`                        |
| **Gemini Enterprise** (Vertex AI)                            | Google ADC, keyless                     |
| **AWS Bedrock**                                              | IAM credentials                         |
| **GitHub Copilot**                                           | GitHub CLI session                      |
| **OpenRouter**                                               | `OPENROUTER_API_KEY`                    |
| **Nebius / Fireworks / Baseten / NVIDIA NIM / Mistral**      | Provider API key                        |
| **OpenAI-compatible** (LiteLLM, Ollama, LM Studio, gateways) | Base URL + key                          |

<details>
<summary><b>GitHub Copilot</b></summary>

<br/>

The GitHub Copilot provider routes inference through the OpenAI-compatible Copilot API (`https://api.githubcopilot.com`), so teams can reuse an existing Copilot subscription instead of provisioning a separate inference key.

1. Select `GitHub Copilot` during `openwiki --init`. If you have an active [GitHub CLI](https://cli.github.com) session, OpenWiki detects it and offers to reuse it. Otherwise, press <kbd>Tab</kbd> at the credential prompt to run `gh auth login` and sign in.
2. Choose a model (for example `gpt-5.5`).

OpenWiki leaves the token in the GitHub CLI's own credential store. For CI or another headless environment, set `COPILOT_API_KEY` to a GitHub **OAuth token**. Personal Access Tokens are rejected by the Copilot API for third-party integrations. The local config can stay token-free:

```env
OPENWIKI_PROVIDER="copilot"
OPENWIKI_MODEL_ID="gpt-5.5"
```

In CI, set the `COPILOT_API_KEY` repository secret and export `OPENWIKI_PROVIDER=copilot`.

</details>

<details>
<summary><b>AWS Bedrock</b></summary>

<br/>

The `bedrock` provider calls foundation models on AWS Bedrock using IAM credentials rather than a single vendor key:

```bash
OPENWIKI_PROVIDER=bedrock
BEDROCK_AWS_ACCESS_KEY_ID=your-access-key-id
BEDROCK_AWS_SECRET_ACCESS_KEY=your-secret-access-key
BEDROCK_AWS_REGION=us-east-1
OPENWIKI_MODEL_ID=anthropic.claude-sonnet-5
```

When explicit Bedrock credentials are not set, OpenWiki uses the AWS SDK default credential provider chain (OIDC/web identity, IAM roles, AWS profiles, ECS/EC2). The region resolves from `BEDROCK_AWS_REGION`, `AWS_REGION`, or `AWS_DEFAULT_REGION`. Available model IDs depend on which foundation models you have enabled in your account and region, so there is no preset list; paste the Bedrock model ID directly.

Some newer models only accept on-demand invocation through a cross-region inference profile. If you see `ValidationException: Invocation of model ID ... with on-demand throughput isn't supported`, prefix the model ID with the profile's region code, for example `us.anthropic.claude-sonnet-5`. Your IAM policy then also needs `bedrock:InvokeModel` / `InvokeModelWithResponseStream` on both the `foundation-model` and `inference-profile` resource types.

</details>

<details>
<summary><b>Gemini (AI Studio) and Gemini Enterprise (Vertex AI)</b></summary>

<br/>

**Gemini (AI Studio)** runs Google's Gemini models with a single API key:

```bash
OPENWIKI_PROVIDER=gemini
GEMINI_API_KEY=your-ai-studio-key
```

**Gemini Enterprise** runs models from the Gemini Enterprise Model Garden (formerly Vertex AI): Google's Gemini/Gemma, Anthropic's Claude, and partner/open-weight models (Llama, Mistral, DeepSeek, Qwen). It routes each model ID to the right API surface automatically and uses no API key. Authentication happens with Google Application Default Credentials (ADC):

- a service account key file via `GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json`,
- user credentials from `gcloud auth application-default login`, or
- workload identity when running on Google Cloud or in CI.

```bash
OPENWIKI_PROVIDER=gemini-enterprise
GOOGLE_CLOUD_PROJECT=your-gcp-project
GOOGLE_CLOUD_LOCATION=global   # optional, defaults to global
```

Set `OPENWIKI_MODEL_ID` to any Model Garden model. Gemini and Claude ship as presets; partner models are reached by pasting their ID (for example `publishers/meta/models/llama-3.3-70b-instruct-maas`). The credentials need Vertex AI access (`roles/aiplatform.user`), and the models must be enabled in the Model Garden. The `global` endpoint serves Gemini and Claude with the best availability; set `GOOGLE_CLOUD_LOCATION` to a regional endpoint for data residency, and always set it explicitly for region-specific partner (MaaS) models.

For CI, authenticate before the update job runs (for example with [`google-github-actions/auth`](https://github.com/google-github-actions/auth)) and set `OPENWIKI_PROVIDER=gemini-enterprise` and `GOOGLE_CLOUD_PROJECT` in the job environment.

</details>

<details>
<summary><b>OpenAI (ChatGPT login)</b></summary>

<br/>

The `openai-chatgpt` provider calls OpenAI's Codex backend using your ChatGPT subscription instead of a metered API key, drawing on your Plus/Pro/Team plan's included Codex usage. It serves the same model list as the `openai` provider.

```bash
OPENWIKI_PROVIDER=openai-chatgpt openwiki code --init
# or
OPENWIKI_PROVIDER=openai-chatgpt openwiki personal --init
```

The wizard opens `https://auth.openai.com` in your browser (and prints the URL for headless/SSH use). After you sign in, OpenWiki captures the OAuth callback, shows the signed-in email and plan, and continues to model selection. It stores the access token, refresh token, expiry, account id, email, and plan in `~/.openwiki/.env`. These are managed for you and the access token is refreshed automatically, so you normally never edit them by hand. Treat the refresh token like a password.

</details>

<details>
<summary><b>OpenAI-compatible endpoints (LiteLLM, Ollama, LM Studio, gateways)</b></summary>

<br/>

The `openai-compatible` provider targets any OpenAI-compatible chat-completions endpoint via a required base URL. Set the model ID to whatever the endpoint exposes.

```bash
# Hosted gateway (for example Requesty, which fronts many upstream providers)
OPENWIKI_PROVIDER=openai-compatible
OPENAI_COMPATIBLE_API_KEY=your-gateway-key
OPENAI_COMPATIBLE_BASE_URL=https://router.requesty.ai/v1
OPENWIKI_MODEL_ID=openai/gpt-5.5
```

```bash
# EU-hosted gateway (for example Opper, which serves 700+ models behind one key)
OPENWIKI_PROVIDER=openai-compatible
OPENAI_COMPATIBLE_API_KEY=your-opper-key
OPENAI_COMPATIBLE_BASE_URL=https://api.opper.ai/v3/compat
OPENWIKI_MODEL_ID=claude-sonnet-4-6
```

```bash
# Ollama, after `ollama serve` and `ollama pull llama3.2`
OPENWIKI_PROVIDER=openai-compatible
OPENAI_COMPATIBLE_API_KEY=ollama
OPENAI_COMPATIBLE_BASE_URL=http://localhost:11434/v1
OPENWIKI_MODEL_ID=llama3.2
```

```bash
# LM Studio, after starting the local server from the Developer tab
OPENWIKI_PROVIDER=openai-compatible
OPENAI_COMPATIBLE_API_KEY=lm-studio
OPENAI_COMPATIBLE_BASE_URL=http://localhost:1234/v1
OPENWIKI_MODEL_ID=your-loaded-model-id
```

Some local servers ignore the API key value, but API-key mode still requires
`OPENAI_COMPATIBLE_API_KEY` because the client expects one.

**Microsoft Entra ID gateways.** During interactive `openwiki --init`, select
OpenAI-compatible, then Microsoft Entra ID. Enter the HTTPS API root, the token
scope accepted by your gateway, and the model ID. OpenWiki saves these settings
for later `--update` runs; it does not ask for or store an access token. Azure
Identity must be configured separately in each environment that runs OpenWiki.
For non-interactive runs, set the same values explicitly:

```bash
OPENWIKI_PROVIDER=openai-compatible
OPENAI_COMPATIBLE_AUTH=entra-id
OPENAI_COMPATIBLE_BASE_URL=https://gateway.example.com/openai/v1
OPENAI_COMPATIBLE_ENTRA_SCOPE=api://gateway-application-id/.default
OPENWIKI_MODEL_ID=your-gateway-model
```

`OPENAI_COMPATIBLE_ENTRA_SCOPE` defaults to
`https://cognitiveservices.azure.com/.default` for Azure OpenAI. Custom gateways
may require a different scope. Azure Identity obtains and refreshes the bearer
token on model requests, so no `OPENAI_COMPATIBLE_API_KEY` is needed in Entra
mode. Generated CI workflows retain the mode and scope but still require you to
configure an unattended Azure Identity credential in CI.

For workload identity federation, provide `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`,
and `AZURE_FEDERATED_TOKEN_FILE` in the environment running OpenWiki. The file
variable must point to the runner-provided federated token file; do not paste
the token into OpenWiki or commit the file. When the file variable is set,
OpenWiki uses `WorkloadIdentityCredential` rather than another credential in
the default chain. If it is not set, OpenWiki uses `DefaultAzureCredential`.

**Streaming-only gateways.** Some gateways serve only the streaming transport: a non-streaming request is either rejected outright (`Stream must be set to true`) or answered with HTTP 200 and empty content, which leaves you with a blank wiki and no error. OpenWiki issues non-streaming requests internally, so force the streaming transport for those endpoints:

```bash
OPENWIKI_OPENAI_COMPATIBLE_STREAMING=true
```

It stays off by default because this provider points at arbitrary third-party endpoints, where SSE is not guaranteed to survive proxies and load balancers. Enabling it also makes the client report estimated rather than server-reported token counts.

**Reasoning-capable gateways.** OpenAI-compatible endpoints are user-supplied, so OpenWiki does not assume that an arbitrary model supports reasoning controls. If your gateway accepts OpenAI-style reasoning effort, opt in explicitly before setting `OPENWIKI_REASONING_EFFORT`:

```bash
OPENWIKI_OPENAI_COMPATIBLE_REASONING_EFFORT_SUPPORTED=true
OPENWIKI_REASONING_EFFORT=high
```

When `OPENWIKI_OPENAI_COMPATIBLE_USE_RESPONSES_API=true` is also set, the effort is sent through the Responses API reasoning field. Otherwise it is sent as the chat-completions `reasoning_effort` model argument.

</details>

<details>
<summary><b>Alternative base URLs, OpenRouter pinning, and retries</b></summary>

<br/>

**Alternative base URLs.** Route a provider at a self-hosted or proxied gateway by setting its base URL alongside its key: `ANTHROPIC_BASE_URL`, `OPENAI_BASE_URL`, `BASETEN_BASE_URL`, `FIREWORKS_BASE_URL`, `NVIDIA_BASE_URL`, `MISTRAL_BASE_URL`, `COPILOT_BASE_URL`, or `OPENROUTER_BASE_URL` (for example, OpenRouter's regional `https://us.openrouter.ai/api/v1`). The `openai` provider routes tool calls through the Responses API (`/v1/responses`), which is useful for gateways that expose it.

```bash
OPENWIKI_PROVIDER=anthropic
ANTHROPIC_API_KEY=your-key
ANTHROPIC_BASE_URL=https://your-gateway.example.com/anthropic
```

**OpenRouter provider pinning.** When OpenRouter serves a model through multiple upstreams, restrict routing with a provider or comma-separated allowlist:

```bash
OPENWIKI_PROVIDER=openrouter
OPENROUTER_API_KEY=your-key
OPENWIKI_OPENROUTER_PROVIDER_ONLY=Novita
```

**Output-token limit.** OpenWiki uses a 16,384-token per-request default for modern Claude 4/5 models because older LangChain model metadata otherwise limits newer Claude aliases to 4,096 tokens. Set a provider-neutral limit for the currently selected model with:

```bash
OPENWIKI_MAX_OUTPUT_TOKENS=16384
```

OpenWiki maps this setting to the selected provider's request shape. Custom models otherwise retain their provider or SDK default, since their supported output windows are not known to OpenWiki.

**OpenRouter output-token cap.** By default no `max_tokens` is sent, so OpenRouter's credit pre-check budgets for the model's full advertised output ceiling — on a low credit balance every request can fail with a 402 error. Existing installations can keep an OpenRouter-specific cap with:

```bash
OPENWIKI_OPENROUTER_MAX_TOKENS=8192
```

The OpenRouter-specific setting takes precedence over `OPENWIKI_MAX_OUTPUT_TOKENS` for OpenRouter runs. A cap trades those hard 402 failures for possible truncation when a long wiki generation genuinely needs more output tokens, so prefer the largest value your balance allows.

For native worker concurrency and provider retry settings, see [Parallel page workers](#parallel-page-workers).

**Bedrock stream idle timeout.** For the Bedrock provider, set `OPENWIKI_STREAM_IDLE_TIMEOUT` to control how long the client waits for the first or next streamed response chunk, for example `OPENWIKI_STREAM_IDLE_TIMEOUT=300000`. The value is milliseconds and must be an integer from `0` to `2147483647`. Set it to `0` to disable the watchdog. If unset, OpenWiki preserves the `@langchain/aws` provider default. Prefer a sufficiently long finite timeout over disabling the watchdog so a stalled stream cannot hang forever.

**Reasoning effort.** Set `OPENWIKI_REASONING_EFFORT` to configure reasoning for a supported provider and model. OpenAI GPT-5.6 models use the Responses API values `none`, `low`, `medium`, `high`, `xhigh`, and `max`. Gemini 3.6 Flash maps `low`, `medium`, and `high` to Gemini's thinking level. NVIDIA NIM's Nemotron 3 Super supports `none`, `low`, and `high`. In an interactive chat, use `/effort` to choose an available value or `/effort default` to restore the provider default. Leave the variable unset to preserve the provider default; invalid provider, model, or effort combinations fail before a request is sent.

</details>

> [!NOTE]
> If there is an inference provider or model you would like to see added, please open a PR.

## Command reference

```sh
openwiki                         # interactive chat, code mode, current repo
openwiki personal                # interactive chat, personal brain
openwiki "generate docs"         # start with an initial request
openwiki -p "what can you do?"   # one-shot, print, and exit
openwiki --init                  # initialize code docs (personal: openwiki personal --init)
openwiki --update                # update code docs (personal: openwiki personal --update)
openwiki visualize               # interactive graph + live reader
openwiki visualize openwiki --export docs/openwiki-visualizer  # static graph + reader
openwiki link [directory]         # create and manage named wiki workspaces
openwiki workspace use <name>     # set the current repository's active workspace
openwiki workspace current|clear  # inspect or clear the active workspace
openwiki auth <provider>         # authenticate a connector (slack, gmail, x, notion)
openwiki ingest <source>         # run connector ingestion (all, or a connector/instance)
openwiki integrations list       # show installed coding-agent integrations
openwiki integrations install <bob|codex|claude|opencode|cursor|kiro|omp|antigravity|copilot> [--project [path]]
openwiki integrations uninstall <bob|codex|claude|opencode|cursor|kiro|omp|antigravity|copilot> [--project [path]]
openwiki --help                  # full help
```

In chat, `/api-key` updates the current provider key and `/langsmith-key` updates or clears LangSmith tracing credentials, both with masked prompts.

## Telemetry

OpenWiki collects anonymous, aggregate usage data to understand how the tool is used and improve it. Telemetry is on by default and easy to turn off.

**Collected** on a single `openwiki_run` event, keyed by a random install ID in `~/.openwiki/install-id`: the command (init / update), the outcome (success / failure / no-op) with a coarse error category on failure (never the message), and at setup only, the brain mode, model provider, and configured connector names.

**Never collected:** file contents, repository data or names, credentials, prompts, model output, connector payloads, error messages, file paths, URLs, model IDs, run duration, or your IP address. Interactive chat, `auth`, and `ingest` are not recorded. Scheduled/CI runs are tagged as anonymous reliability data under a shared CI identifier and never counted as installs.

Opt out with either environment variable, or add the first line to `~/.openwiki/.env` to disable permanently:

```sh
export OPENWIKI_TELEMETRY_DISABLED=1
export DO_NOT_TRACK=1   # cross-tool standard
```

To see exactly what a run would send, add `--telemetry-file=<path>` to any run.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a PR. We intentionally keep PRs tightly scoped to one change each, and PRs that bundle unrelated changes may be closed with a request to split them.

## License

[MIT](./LICENSE)
