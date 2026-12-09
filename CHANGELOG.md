# openwiki

## Unreleased

### Minor Changes

- Full-screen interactive TUI: the chat/run surface now renders in the alternate screen buffer (`fullscreen-ink`) inside a scrollable viewport (`ink-scroll-view`), with SGR mouse-wheel and PageUp/PageDown scrolling, bottom-follow for new output, and main-screen restoration on exit (including hard `process.exit` paths).

- No telemetry: removed the PostHog client, install ID, first-run disclosure, `--telemetry-file` flag, and the release build-channel stamp. Error-classification helpers used by diagnostics are kept; nothing about a run is reported anywhere.

- Removed the LangSmith connector, setup step and tracing environment keys entirely.

- Bilibili connector (personal mode): captures video metadata, timestamped closed captions and AI summaries from public bilibili APIs. Metadata works anonymously; captions and summaries use a `SESSDATA` login cookie stored in `~/.openwiki/.env`. Configure videos (URLs/BV ids) or UP host mids in `~/.openwiki/connectors/bilibili/config.json`, then `openwiki ingest bilibili`.

- Bilibili keyword search: `queries` in the connector config (or the ingest tool input) searches bilibili and ingests the top videos per query, bounded by `maxItemsPerQuery`.

- Connector ingestion is now exposed to host agents: the MCP server and the Pi extension register `openwiki_ingest_connector`, so Claude Code, Pi and every other integration can pull connector sources (including bilibili videos, uploaders and keyword searches) into raw data without editing config files.

- Durable default wiki language: `OPENWIKI_LANGUAGE` in `~/.openwiki/.env` applies when neither `--language` nor the wiki's recorded language pins one (precedence flag > history > env > `en`); invalid values are rejected.

- Single OpenAI-wire engine: every provider now runs through `@langchain/openai`. Removed the native Anthropic, Bedrock, Gemini/Vertex, OpenRouter and Entra/ChatGPT/Copilot/Bob auth stacks and their SDK dependencies. Anthropic and Gemini remain as presets pointing at their vendors' OpenAI-compatible endpoints (vendor-native features such as extended-thinking signatures and prompt caching are not exposed); OpenRouter is a plain compatible preset with attribution headers and optional upstream pinning.
- Vendored [models.dev](https://models.dev) catalog: 288 OpenAI-compatible presets (including Chinese providers and keyless local endpoints) with per-preset models, reasoning efforts and base-URL overrides. The catalog is frozen at build time (`src/config/models-catalog.json`); maintainers refresh it with `pnpm sync:models`. End users never fetch it at runtime.
- One Custom (OpenAI-compatible) entry for private gateways, LiteLLM and Ollama: base URL + API key + free-text model ID, persisted to `~/.openwiki/.env`.
- Provider and model pickers are type-to-filter and windowed (setup wizard and the chat `/provider` / `/model` menus) so the full catalog stays usable in a terminal.
- Credential diagnostics are scoped to the active provider instead of listing every catalog preset's keys.
- Debug-dump redaction covers every catalog credential key (including `*_TOKEN` / `*_KEY` shapes) and every `*_BASE_URL` override, not a hardcoded handful.

## 0.9.0

### Minor Changes

- #1081 `686fee5` Thanks [@rstuhlmuller](https://github.com/rstuhlmuller)! - Allow MCP hosts to defer unrelated stale Claim pages during focused updates while preserving their evidence debt. Stop asserting that every repository has a scheduled update workflow.

- #1069 `7bff3c6` Thanks [@p4norman](https://github.com/p4norman)! - `openwiki visualize` can open on a specific page: a `#page=<id>` URL fragment (for example `http://localhost:4300/#page=architecture/overview`) selects that page on first load. An unknown id opens the default entry page as before.

## 0.8.0

### Minor Changes

- #818 `778fec5` Thanks [@alebgl77](https://github.com/alebgl77)! - feat: add Mistral as a model provider (`MISTRAL_API_KEY`, optional `MISTRAL_BASE_URL`)

- #1103 `959616e` Thanks [@MohammedAlkindi](https://github.com/MohammedAlkindi)! - Show the update planner the recent commit messages after each page's baseline, as hints about where to look, so it can route a change by its intent and not only by the files it touched.

### Patch Changes

- #1102 `aa2eaec` Thanks [@MohammedAlkindi](https://github.com/MohammedAlkindi)! - Cap the changed paths and Claims issues in the `openwiki_begin` result, with exact totals and truncated flags, so an update with a lot of drift no longer sends MCP hosts well over 100k characters.

- #1105 `7adf35c` Thanks [@MohammedAlkindi](https://github.com/MohammedAlkindi)! - Check each page baseline once when fast-forwarding page coverage, so starting an update on a wiki with many pages launches far fewer Git processes.

## 0.7.3

### Patch Changes

- #1047 `0c41be9` Thanks [@naveecode](https://github.com/naveecode)! - fix: stream Anthropic (direct and Vertex) requests so `OPENWIKI_MAX_OUTPUT_TOKENS` can go above ~21,333 tokens without the Anthropic SDK rejecting them as "Streaming is required for operations that may take longer than 10 minutes"

- #1075 `e0627a6` Thanks [@jrodeiro5](https://github.com/jrodeiro5)! - Stop a repository worker after five plan or page submissions instead of letting it resubmit a rejected payload until the recursion limit. A page worker that hits the cap is skipped and reconsidered on the next update.

- #1065 `6b30dea` Thanks [@jkennedyvz](https://github.com/jkennedyvz)! - Enforce the docs-only write boundary for repository chat, preventing source-file mutations while preserving targeted reads.

- #1044 `d3b953e` Thanks [@naveecode](https://github.com/naveecode)! - fix: do not record git error text as `gitHead` in a repository with no commits

- #1079 `e08af96` Thanks [@xpeng5278-web](https://github.com/xpeng5278-web)! - Do not retry a connector fetch after the caller's AbortSignal cancels it.

- #1072 `d4a4b26` Thanks [@RaphaelFakhri](https://github.com/RaphaelFakhri)! - Keep combining marks in wiki search and read section anchors, so headings in scripts such as Devanagari or Thai, and headings with decomposed accents, get the same anchors as on GitHub.

- #1062 `efb2f7e` Thanks [@SU-AN-coder](https://github.com/SU-AN-coder)! - fix(pi): start the MCP bridge as Node or Bun under a compiled host

- #1056 `47cb6a6` Thanks [@MTG-Thomas](https://github.com/MTG-Thomas)! - Expose wiki search, section reads, and linked workspace discovery in Pi alongside the existing generation tools, honoring the configured OpenWiki directory.

- #1080 `7d0691c` Thanks [@Macedopy](https://github.com/Macedopy)! - fix: expose recorded page provenance in openwiki_read

- #1086 `7bb583d` Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies to address security vulnerabilities in DOMPurify, Azure authentication, request parsing, HTTP transport, and schema validation.

- #1045 `9dc215f` Thanks [@naveecode](https://github.com/naveecode)! - fix: keep a page's update checkpoint and require a full review when its baseline commit is missing (for example in a shallow clone)

- #990 `6c14bff` Thanks [@dependabot](https://github.com/apps/dependabot)! - Use a React 19-compatible CLI renderer and keep browser graph types independent of the Node.js graph loader.

- #1063 `5c39cbe` Thanks [@MTG-Thomas](https://github.com/MTG-Thomas)! - Avoid claiming that scheduled maintenance is active in generated agent guidance. Direct readers to the repository's configured maintenance process and completed runs, including when wiki updates are managed externally.

- #1052 `216e602` Thanks [@rahul05ranjan](https://github.com/rahul05ranjan)! - Fix visualize rendering when frontmatter is terminated by end-of-file instead of a closing delimiter.

- #1070 `a3a8584` Thanks [@jipeng6036-del](https://github.com/jipeng6036-del)! - Fix in-page links to pages with non-ASCII filenames in `openwiki visualize`, which opened a 404 instead of navigating in the reader.

- #1050 `21c20af` Thanks [@naveecode](https://github.com/naveecode)! - fix: parse CRLF front matter correctly in the visualizer and preserve an empty body when the closing delimiter is at EOF

- #1076 `bd2956d` Thanks [@jrodeiro5](https://github.com/jrodeiro5)! - Tell repository workers that source files are at the filesystem root and the wiki is under `/openwiki/`, and that plan page paths are Markdown files.

## 0.7.2

### Patch Changes

- #1003 `d1c7fc7` Thanks [@ilaigold](https://github.com/ilaigold)! - fix: allow jsdom 30 as an optional peer

- #1011 `b9471dc` Thanks [@xpeng5278-web](https://github.com/xpeng5278-web)! - fix: treat bedrock throttling as a rate limit for page workers

- #1001 `7b419a8` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - fix: give symbol-only headings a readable section anchor so `openwiki_search` refs to them can be opened with `openwiki_read`

- #1002 `5e4e152` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - fix: let hosts that share a skill directory co-own the installation

- #1008 `c6a84fe` Thanks [@xpeng5278-web](https://github.com/xpeng5278-web)! - fix: keep wiki pages intact when a translation hits the output-token limit

## 0.7.1

### Patch Changes

- #986 `dcf2cc5` Thanks [@drakeo338](https://github.com/drakeo338)! - fix: accept github line anchors on markdown link targets

- #974 `d9d7d99` Thanks [@xiehuanyi](https://github.com/xiehuanyi)! - fix: strip complete terminal escape sequences

- #929 `d316820` Thanks [@c020627](https://github.com/c020627)! - fix: keep every duplicate wiki heading reachable when one already owns the suffix

- #969 `7b24808` Thanks [@Yi-111-a](https://github.com/Yi-111-a)! - fix: treat compact sequence items as front-matter continuations

- #980 `0ff41ef` Thanks [@Zhuoxi2000](https://github.com/Zhuoxi2000)! - fix: stamp anchors with malformed percent escapes instead of throwing

- #958 `fd7ff2a` Thanks [@breken-ai](https://github.com/breken-ai)! - fix: insert prompt values literally instead of as replacement patterns

- #913 `1853fbf` Thanks [@sloemo01](https://github.com/sloemo01)! - fix: retry a page worker once before skipping its page

- #981 `0b1e992` Thanks [@tollenceld](https://github.com/tollenceld)! - fix: preserve optional tool parameters for openai-compatible models

- #865 `8330d7c` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: scope update planning to explicit requests

- #979 `bedcdec` Thanks [@SammyTourani](https://github.com/SammyTourani)! - fix: serialize concurrent file operations on the same wiki page

- #957 `16b0aaf` Thanks [@breken-ai](https://github.com/breken-ai)! - fix: ignore link syntax inside code when validating wiki links

- #955 `277806a` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - fix: prioritize stable workspace ids over display names

- #989 `bc383a4` Thanks [@colifran](https://github.com/colifran)! - fix: update vulnerable dependencies

## 0.7.0

### Minor Changes

- #966 `0f2060f` Thanks [@waseem-k-08](https://github.com/waseem-k-08)! - Add a GitHub Copilot CLI integration: `openwiki integrations install copilot`.

- #975 `c5d7a6d` Thanks [@colifran](https://github.com/colifran)! - feat: add entra auth configuration and token provider

## 0.6.1

### Patch Changes

- #938 `efe6f0f` Thanks [@SammyTourani](https://github.com/SammyTourani)! - fix: `--debug` now shows the innermost cause of a failed run, such as the network error behind "Connection error."

- #937 `261022d` Thanks [@ind1go](https://github.com/ind1go)! - Correct MCP generation for IBM Bob.

- #840 `d64ac87` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - Fix `.last-update.json` being written non-atomically, which could leave it truncated/corrupted under a failed or concurrent write and silently discard the crash guard's interrupted-status signal.

- #901 `7495044` Thanks [@mbbernstein](https://github.com/mbbernstein)! - fix: flag root-absolute internal wiki links instead of silently accepting them

- #936 `b3b5ea4` Thanks [@ousamabenyounes](https://github.com/ousamabenyounes)! - Keep repository claim evidence line references in sync when cited blocks move.

- #902 `3e4ae0c` Thanks [@mbbernstein](https://github.com/mbbernstein)! - fix: report pages with code-derived frontmatter or no description after index sync

- #897 `d8ebf56` Thanks [@tuandinh0801](https://github.com/tuandinh0801)! - feat: ship openwiki as a native pi package

- #933 `fbe642d` Thanks [@lnhsingh](https://github.com/lnhsingh)! - feat: stop code mode from creating CLAUDE.md

- #926 `d7a5266` Thanks [@c020627](https://github.com/c020627)! - fix: keep every OKF wiki operation in `error_detail` instead of dropping four of them

- #866 `da9a6ae` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: normalize malformed OpenRouter success responses

- #906 `7706ef8` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - Keep repository generation running when a planner submits a different plan after one is already installed.

- #952 `f0ee52b` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - fix: return readable references for wiki introductions

- #888 `865e9f6` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - Prevent agents from running arbitrary host shell commands and direct repository inspection through OpenWiki's constrained filesystem tools.

## 0.6.0

### Minor Changes

- #893 `53fba6b` Thanks [@tuandinh0801](https://github.com/tuandinh0801)! - feat: add Oh My Pi (`omp`) coding-agent integration

- #903 `4e84ff0` Thanks [@eugeneliu-86](https://github.com/eugeneliu-86)! - feat: run repository page workers in parallel

- #905 `0c0b35d` Thanks [@colifran](https://github.com/colifran)! - feat: implement openwiki search, read, and link to support queryable wikis over mcp and wiki linking for multi-wiki reads

### Patch Changes

- #922 `05197b7` Thanks [@colifran](https://github.com/colifran)! - feat: add an Antigravity CLI coding-agent integration

- #932 `b83e1f2` Thanks [@IgorTodorovskiIBM](https://github.com/IgorTodorovskiIBM)! - fix: stream IBM Bob responses so long generations do not time out

- #914 `812cb48` Thanks [@drakeo338](https://github.com/drakeo338)! - fix: replace legacy unmarked OpenWiki section instead of appending a duplicate

- #917 `0f5224f` Thanks [@changingshow](https://github.com/changingshow)! - fix: resolve url-encoded filenames in graph links

- `d3e5f21` Thanks [@colifran](https://github.com/colifran)! - fix: disable host shell execution in personal mode

## 0.5.2

### Patch Changes

- #780 `bf7b08b` Thanks [@caseyg](https://github.com/caseyg)! - feat: add ibm bob as a provider and coding-agent host

- #869 `9b35620` Thanks [@radekfojtik](https://github.com/radekfojtik)! - fix: add claude opus 5 to the anthropic and vertex model lists

- #870 `f71581b` Thanks [@pranaypolishetti26](https://github.com/pranaypolishetti26)! - feat: add kiro coding-agent integration

- #801 `2c90e13` Thanks [@ousamabenyounes](https://github.com/ousamabenyounes)! - feat: map gemini reasoning effort to thinking level

- #777 `cf0700f` Thanks [@danielsogl](https://github.com/danielsogl)! - fix: import AGENTS.md into the managed CLAUDE.md block

- #863 `fc62fb6` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: require Node.js 22.22.0 or newer

- #788 `4cd2e5f` Thanks [@HwangJohn](https://github.com/HwangJohn)! - feat: let openai-compatible opt into reasoning effort

- #861 `1692ebb` Thanks [@HwangJohn](https://github.com/HwangJohn)! - Normalize redundant nested text content arrays for OpenAI-compatible Chat Completions requests so strict vLLM servers accept replayed tool output.

- #862 `3994b9a` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: coerce roleless repository worker stream messages

- #864 `2c6367e` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: retry transient openrouter provider 404 errors

- #848 `054db7c` Thanks [@kowshikdev](https://github.com/kowshikdev)! - fix: only restamp page-manifest entries a run actually regenerated

- #872 `11cc526` Thanks [@tuandinh0801](https://github.com/tuandinh0801)! - fix: instruct repository planner to invoke submit_plan directly without conversational text

- #856 `590b1bb` Thanks [@radekfojtik](https://github.com/radekfojtik)! - fix: route Vertex AI xAI Grok model IDs to the OpenAI-compatible surface

- #859 `1b84ea8` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: ignore windows ctime drift while fingerprinting

- #847 `f4ca24f` Thanks [@kowshikdev](https://github.com/kowshikdev)! - fix: add OPENAI_COMPATIBLE_STREAM_MESSAGES_ENV_KEY to MANAGED_ENV_KEYS

- #881 `8175e29` Thanks [@marliechorgan](https://github.com/marliechorgan)! - fix: report a claim whose evidence now traverses a symbolic link as unresolved instead of aborting the update

- #885 `7f81688` Thanks [@green-creeper](https://github.com/green-creeper)! - fix: tighter redaction of API keys in CredentialDiagnosticsPanel

## 0.5.1

### Patch Changes

- #810 `65dbd57` Thanks [@jkennedyvz](https://github.com/jkennedyvz)! - Modernize runtime and development dependencies, upgrade pnpm, and pin the patched `qs` transitive dependency.

- #794 `3e180e9` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - fix: unescape .env values in a single atomic pass

- #796 `4364f25` Thanks [@Yashwanth-Kumar-Kotla](https://github.com/Yashwanth-Kumar-Kotla)! - fix: allow the google fonts origins the visualizer page requests

- #832 `2a22e41` Thanks [@smoochy](https://github.com/smoochy)! - feat: show the error stack in the debug diagnostics panel

- #838 `9a3a2d8` Thanks [@ousamabenyounes](https://github.com/ousamabenyounes)! - fix: accept empty-string env vars in MCP connector env resolution

- #806 `a0c864a` Thanks [@colifran](https://github.com/colifran)! - feat: declutter visualizer graph labels

- #841 `fb3c4c2` Thanks [@mdrxy](https://github.com/mdrxy)! - fix: preserve CLAUDE.md files that only import AGENTS.md

- #846 `b4a8045` Thanks [@ousamabenyounes](https://github.com/ousamabenyounes)! - fix: render assistant text emitted from top-level model request streams

- #808 `83ece67` Thanks [@colifran](https://github.com/colifran)! - fix: update fast-uri to address high severity security vulnerabilities

- #817 `eb914e2` Thanks [@Christian-Sidak](https://github.com/Christian-Sidak)! - fix: handle updates-mode stream chunks for openai-compatible provider

## 0.5.0

### Minor Changes

- #720 `6ba64c9` Thanks [@colifran](https://github.com/colifran)! - feat: add durable page-level resumability across local, CI, and host runs

### Patch Changes

- #743 `0492b5e` Thanks [@Christian-Sidak](https://github.com/Christian-Sidak)! - fix: set maxTokens on Bedrock Converse API calls to avoid 4096-token default cap

- #414 `e280c17` Thanks [@bikeusaland](https://github.com/bikeusaland)! - fix: correct git-repo incremental diff and isolate connector ingestion failures

- #744 `7c3a540` Thanks [@Christian-Sidak](https://github.com/Christian-Sidak)! - fix: force streaming for GitHub Copilot non-GPT-5 models to prevent empty responses from DeepAgents internal invoke calls

- #748 `2d6a36c` Thanks [@easyhak](https://github.com/easyhak)! - feat: add cursor coding-agent integration target

- #416 `0bd0ac2` Thanks [@bikeusaland](https://github.com/bikeusaland)! - fix: make OpenRouter debug-fetch patch concurrency-safe

- #789 `84c8d6c` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: allow the native repository planner to repeat an accepted plan without aborting the run.

- #769 `58a1358` Thanks [@colifran](https://github.com/colifran)! - feat: reconcile page Claims sparsely so updates retain unaffected Claims without round-tripping their statements and evidence through the model, while exposing complete Claims through optional on-demand inspection

- #761 `97c6ef0` Thanks [@easyhak](https://github.com/easyhak)! - fix: reject an unrecognized `--language` value instead of silently generating an English wiki

- #767 `06eedd1` Thanks [@forrinzhao](https://github.com/forrinzhao)! - fix: tolerate human-readable "not found" errors from DeepAgents backends when rolling back failed page workers and deleting non-existent pages, instead of aborting the whole run

- #781 `6be1e01` Thanks [@colifran](https://github.com/colifran)! - fix: tolerate windows stat identity drift while fingerprinting

## 0.4.3

### Patch Changes

- #740 `ec95f45` Thanks [@colifran](https://github.com/colifran)! - fix: finalize repository generation once when source changes during a run

## 0.4.2

### Patch Changes

- #737 `d9e958b` Thanks [@colifran](https://github.com/colifran)! - fix: allow init and update runs to snapshot pages that do not exist yet

## 0.4.1

### Patch Changes

- #724 `57948ad` Thanks [@akyourowngames](https://github.com/akyourowngames)! - fix: keep hint/legend overlay inside the graph panel and make background clicks no longer clear the reader

- #730 `9f95289` Thanks [@colifran](https://github.com/colifran)! - fix: stabilize generated wiki formatting and claims hashes

- #728 `d219653` Thanks [@colifran](https://github.com/colifran)! - fix: prevent invalid optional OKF metadata from aborting wiki generation by repairing or removing it deterministically

- #732 `ca4e21b` Thanks [@colifran](https://github.com/colifran)! - fix: skip failed page workers without aborting updates

## 0.4.0

### Minor Changes

- #581 `fab0a3f` Thanks [@JHSeo-git](https://github.com/JHSeo-git)! - feat: adopt okf v0.2 with code-owned generated provenance

- #638 `c1ca21b` Thanks [@colifran](https://github.com/colifran)! - feat: add grounded claims for self-correcting code wikis

- #713 `4882ba3` Thanks [@colifran](https://github.com/colifran)! - feat: replace repository generation with a resumable page-job lifecycle

### Patch Changes

- #685 `392de6f` Thanks [@colifran](https://github.com/colifran)! - feat: add openwiki integrations for coding agents

- #711 `1c70d0f` Thanks [@kido5217](https://github.com/kido5217)! - feat: add opencode coding-agent integration target

- #675 `6ffa7b6` Thanks [@green3sf](https://github.com/green3sf)! - fix: omit unsupported prompt cache retention from GPT-5.6 ChatGPT requests

- #674 `da87fa0` Thanks [@BenjiKo14](https://github.com/BenjiKo14)! - feat: add a resizable, collapsible graph panel to the visualizer

- #682 `04511de` Thanks [@colifran](https://github.com/colifran)! - chore: improve init and update terminal ux

- #459 `21746ce` Thanks [@geonwoo-jeong](https://github.com/geonwoo-jeong)! - feat: configure model output and bedrock stream limits

- #548 `31dddea` Thanks [@GautamSharma99](https://github.com/GautamSharma99)! - fix: run clean updates when the requested output language changes

- #274 `98ccf03` Thanks [@akyourowngames](https://github.com/akyourowngames)! - feat: support OPENWIKI_CONFIG_DIR env var and display configurable paths

- #634 `a943efb` Thanks [@jyje](https://github.com/jyje)! - feat: add configurable reasoning effort via OPENWIKI_REASONING_EFFORT for supported OpenAI GPT-5.6 and NVIDIA NIM models

- #692 `ecec08c` Thanks [@colifran](https://github.com/colifran)! - feat: project claims evidence into okf v0.2 sources front matter and stamp durable machine verification after complete claims reconciliation

- #715 `dee5272` Thanks [@colifran](https://github.com/colifran)! - chore: implement better claims reconciliation guidance

- #660 `bbae2dd` Thanks [@JayDataEngineer](https://github.com/JayDataEngineer)! - fix: stream updates instead of messages for openai-compatible providers

- #656 `f37c70d` Thanks [@Amzp](https://github.com/Amzp)! - feat: add OPENWIKI_OPENAI_COMPATIBLE_STREAMING=true to force the streaming transport for openai-compatible gateways that return empty content for non-streaming requests

- #678 `ea80ddc` Thanks [@timaxorum](https://github.com/timaxorum)! - chore: serve the visualizer styles as a standalone stylesheet

- #657 `e155526` Thanks [@Aveek-Saha](https://github.com/Aveek-Saha)! - feat: add static export to openwiki visualizer

- #647 `46d437a` Thanks [@IstPlayer](https://github.com/IstPlayer)! - fix: refresh .last-update.json timestamp on no-op updates so freshness checks reflect the actual last run, preserving the wiki's persisted language across the refresh

- #699 `337f890` Thanks [@colifran](https://github.com/colifran)! - feat: regenerate repository wikis from scratch on init

- #684 `46c0a3d` Thanks [@colifran](https://github.com/colifran)! - fix: finalize OKF generated provenance after wiki post-processing so every body change, including whitespace, receives an accurate stamp while front-matter-only changes preserve the prior stamp

## 0.3.3

### Patch Changes

- #619 `250296c` Thanks [@DecentralizedJM](https://github.com/DecentralizedJM)! - feat: add built-in custom-mcp connector for arbitrary mcp sources

- #603 `20f88c9` Thanks [@akyourowngames](https://github.com/akyourowngames)! - fix: gate connector tools to personal/local-wiki runs

- #266 `3dcb382` Thanks [@ousamabenyounes](https://github.com/ousamabenyounes)! - feat: allow openai-compatible provider to opt into responses api

- #566 `c5d41cb` Thanks [@divya0795](https://github.com/divya0795)! - fix: follow `nextCursor` when listing MCP tools, so tools on a paginated server past the first page are discovered and callable instead of rejected as "not returned by tools/list"

- #621 `239f810` Thanks [@danielsogl](https://github.com/danielsogl)! - feat: generate the ci workflow env block from the configured provider

- #635 `9fb0097` Thanks [@Bubblegunn](https://github.com/Bubblegunn)! - fix: sync bundled skills from read-only installations

- #550 `f7c9f13` Thanks [@GautamSharma99](https://github.com/GautamSharma99)! - fix: strip terminal control sequences from streamed Markdown output

- #622 `2865cd6` Thanks [@colifran](https://github.com/colifran)! - feat: add LEDGER, a longitudinal benchmark for wiki grounding and forgetting

- #491 `4f61f7f` Thanks [@jyje](https://github.com/jyje)! - feat: validate selected openai models against api-key availability before inference

- #640 `3a25d09` Thanks [@Christian-Sidak](https://github.com/Christian-Sidak)! - fix: generate CLAUDE.md as a pointer to AGENTS.md on init

- #590 `4fc9dff` Thanks [@pawel-twardziak](https://github.com/pawel-twardziak)! - feat: cap openrouter output tokens with OPENWIKI_OPENROUTER_MAX_TOKENS to avoid 402 errors on low credit balances

## 0.3.2

### Patch Changes

- #616 `7531d61` Thanks [@colifran](https://github.com/colifran)! - fix: pin patched js-yaml and undici via pnpm overrides

- #513 `adc03d6` Thanks [@colifran](https://github.com/colifran)! - chore: reorganize repo code to make into domain specific directories and improve test coverage to prevent regressions

- #610 `c74ae1e` Thanks [@Tomaskobel](https://github.com/Tomaskobel)! - fix: preserve exec bit on dist/cli.js after build

- #599 `f9b9f0d` Thanks [@sudipawtg](https://github.com/sudipawtg)! - Pass Windows `APPDATA` and `LOCALAPPDATA` into stdio MCP child environments so local MCP servers can resolve their config and cache directories.

- #605 `bff302c` Thanks [@dependabot](https://github.com/apps/dependabot)! - chore: bump mermaid from 11.16.0 to 11.16.1

- #611 `817b2a0` Thanks [@colifran](https://github.com/colifran)! - chore: reorganize CLI into domain modules and add test coverage

- #604 `a0e28a3` Thanks [@colifran](https://github.com/colifran)! - fix: harden error classification and run accounting

- #612 `3d51348` Thanks [@colifran](https://github.com/colifran)! - chore: split credentials.tsx pure logic into credentials/ modules with tests

## 0.3.1

### Patch Changes

- #585 `1e6b395` Thanks [@colifran](https://github.com/colifran)! - fix: stop the internal link validator from falsely flagging valid links

- #589 `a86d0ba` Thanks [@colifran](https://github.com/colifran)! - fix: fingerprint innermost cause and chain-walk origin tag

## 0.3.0

### Minor Changes

- #579 `1e818ae` Thanks [@bracesproul](https://github.com/bracesproul)! - Improve coding-agent wiki prompts and make OpenWiki guidance optional and just-in-time.

### Patch Changes

- #555 `ad9c7b5` Thanks [@GautamSharma99](https://github.com/GautamSharma99)! - fix: report rejected and timed-out telemetry sends accurately

- #547 `0aa6ddc` Thanks [@GautamSharma99](https://github.com/GautamSharma99)! - fix: preserve agent instructions when managed markers are malformed

- #560 `5a2e8dc` Thanks [@nick-hollon-lc](https://github.com/nick-hollon-lc)! - refactor: expose openwiki agent graph factory

- #371 `5f8a8fb` Thanks [@DecentralizedJM](https://github.com/DecentralizedJM)! - feat: validate wiki internal links after generation

- #578 `73d8591` Thanks [@dependabot](https://github.com/apps/dependabot)! - chore(deps): bump postcss from 8.5.21 to 8.5.23

- #564 `03128a6` Thanks [@dependabot](https://github.com/apps/dependabot)! - chore(deps): bump the major group with 3 updates

- #568 `13e2f97` Thanks [@divya0795](https://github.com/divya0795)! - fix: display array tool-call arguments as a value list instead of `0=…, 1=…`

- #549 `5323914` Thanks [@GautamSharma99](https://github.com/GautamSharma99)! - fix: serialize concurrent environment saves and isolate temporary files

- #577 `c30edbc` Thanks [@colifran](https://github.com/colifran)! - fix: fetch full git history in scheduled update workflows

- #576 `45d2416` Thanks [@colifran](https://github.com/colifran)! - fix: make the residual agent_error telemetry bucket diagnostic

## 0.2.5

### Patch Changes

- #514 `b8c510f` Thanks [@colifran](https://github.com/colifran)! - chore: setup changeset tooling for automated releases

- #530 `1695c3f` Thanks [@Monkey-wusky](https://github.com/Monkey-wusky)! - fix: allow comma in model id for gateway/proxy routing identifiers

- #533 `fdfdfd8` Thanks [@jyje](https://github.com/jyje)! - fix: keep release workflow opt-in on forks

- #481 `b3b0b43` Thanks [@HwangJohn](https://github.com/HwangJohn)! - fix: ignore stray oauth callback requests

- #455 `161b6a4` Thanks [@colifran](https://github.com/colifran)! - feat: implement native wiki visualizer for openwiki

- #165 `d6e5fbe` Thanks [@n33levo](https://github.com/n33levo)! - feat: exclude paths from doc runs via .openwikiignore

- #504 `63c848c` Thanks [@Mohith26](https://github.com/Mohith26)! - fix: route summarization history offload outside the documented repo

- #534 `aa417e1` Thanks [@colifran](https://github.com/colifran)! - chore(deps): bump @langchain/core to ^1.2.4 to pick up the nested-tracer coalescing fix

- #500 `b469109` Thanks [@colifran](https://github.com/colifran)! - chore: improve health telemetry to better understand and diagnose init and update failures
