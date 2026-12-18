# LFA Enhancement Plan — design document

Date: 2026-09-03 · Repo: `C:\Users\talay\Labornis\LFA` (branch `roster-hof-stills-career-stats`) · Status: **awaiting operator review — nothing implemented yet**

This is the plan you asked for. It covers the five asks in order: (1) what to install, (2) graphics — action shots, video highlights, media coverage, quotes, interviews, storylines, (3) architecture / gameplay / UI / UX, (4) the stats reset for seasons 14 and 15 with rosters and coaches intact, (5) making every simulated game obey the league rule (first to 5; 4-4 → play to 6; 5-5 draw; ~5% clock-ended with nobody on 5).

How it was produced: six read-only code audits, eight tool-research sweeps, three competing proposals scored by three judges, adversarial verification of the load-bearing claims, and a completeness critique — 44 agents in total, plus measurements on a sandbox copy of the engine. Where I would normally have asked you a question, section 2 records the decision I took and its default; change any of them before implementation.

---

## 0. Recommendation in one screen

**Ship the "Hybrid" plan** (2 of 3 judges; the third preferred the zero-dependency variant, and its best ideas are merged in):

1. **P0 — truth first, no installs (≈4 days).** Checkpoint commit → one shared `rules.js` used by *every* score producer (web sim, playoffs, manual entry, stats editor, CLI, history seeder) → the seasons 14/15 reset script → persisted player appearance (so a face never re-rolls) → persisted reports → server error boundary + atomic writes → season-boundary guards. Acceptance: `node --test` green, a manual 6-5 entry returns HTTP 400, reset asserts pass.
2. **P1 — real physics engine on the web path + replay highlights (≈4 days).** `/api/simulate` and playoffs run `engine/engine.js` in a child process (rule-conformant via `rules.js`, with the probabilistic model as fallback and a visible `method` badge), record a position trace per goal, and render it as an in-browser canvas replay (zero deps) and a server-rendered MP4 highlight with scoreboard chrome (one MIT dep + the ffmpeg already on PATH). Freshness fix and matchday UX ride along.
3. **P2 — media coverage with memory (≈4 days).** One `buildReportContext()` feeds both the free local template engine and Claude (structured outputs, opt-in, persisted so it never re-bills or re-rolls); `data/narrative.json` holds personas, quote memory and storyline threads; previews, press conferences, season retrospectives; the 13-season archive finally feeds rivalries and titles.
4. **P3 — AI "press photos" with locked identity (≈3 days, gated).** FLUX.2 klein 4B (Apache-2.0) generates one canonical portrait per player once, then reuses it as a reference for action shots. **Gated on a CUDA torch reinstall** — the Python torch on this machine is CPU-only today.
5. **P4 — gameplay + hygiene (≈2–3 days).** Lineups, home advantage, playoff qualifiers, a11y/responsive, source split, lint, dev loop.

**Install now (everything else is optional or gated):**

```bash
cd C:\Users\talay\Labornis\LFA
npm i @anthropic-ai/sdk@0.123.0      # structured outputs (messages.parse) for media coverage
npm i @napi-rs/canvas@1.0.8          # server-rendered MP4 highlights (MIT, prebuilt Windows binary)
```

That is the whole required list. Node 24.14, ffmpeg 8.1.1 (with `h264_nvenc` and `libx264`), Playwright 1.62, Pillow and CairoSVG are already on the machine and cover the rest. Section 3 has the optional and gated items with exact commands.

**Biggest surprises from the audit (details in section 1):**

- The web app's "Simulate" button **never uses the physics engine**. `simulateMatchWithEngine` in `serve-cards.js` is a probabilistic round model with a clamp. The engine is only reachable from the CLI `simulate.js`.
- The rule lives in **five divergent copies**; season 14 contains six illegal 6-5/5-6 results, the playoff tiebreak still manufactures 6-5 today, and manual score entry accepts anything.
- The physics engine starts **every player in the goalmouth** (`currentPOS [200,0]` for all 150 players in `league.json`), which is why ~36% of engine goals are credited to the wrong team and goalkeepers "score". A six-line formation fix removes it.
- The local Python **torch is CPU-only** (`2.12.0+cpu`); the RTX 5070 Ti is idle until a cu130 wheel is installed in a venv. Every "local AI" item depends on that one command.
- `history.json` carries a **duplicate season 15** plus empty shells for 16, 17 and 18, and a season-15 playoff bracket with 3-2-style scores — all produced by two missing gates (playoffs and "Start Season N+1" are offered mid-season).

---

## 1. Current state — what the audits found

### 1.1 Architecture (unchanged facts)

| Piece | Role | Size |
|---|---|---|
| `build-site.js` | Emits one self-contained `site/index.html` (CSS in `CSS()`, JS in `APP_JS()`, data embedded as constants) | 3,512 lines → 318 KB HTML |
| `serve-cards.js` | HTTP server on :3456; ~30 `/api/*` routes in one 1,250-line `if` chain; procedural SVG illustrations + "stills"; AI and local matchday report generators | 3,641 lines |
| `simulate.js` | CLI match orchestrator using the real engine; subs, coach influence, stats; writes `league.json`/`history.json` | 693 lines |
| `engine/` | Vendored fork of GallagherAiden/footballSimulationEngine v5.0.0 adapted to 6 players | ~1,500 lines |
| `cards.js`, `player-development.js`, `schedule.js`, `manage.js`, `generate-history.js` | Static cards, age curves, stale schedule CLI, CLI admin, archive seeder | |
| `data/*.json` | `league.json` (15 teams, HOF, non-LFA teams), `history.json`, `schedule.json`, `history-archive-s1-s13.json`, `config.json`, `preferences.json`, `pitch.json` | |

Dependencies: `@anthropic-ai/sdk 0.80.0`, `dotenv`. No tests, no lint. Launcher `LFA.bat` (which on exit runs `taskkill /f /im node.exe` — every Node process on the machine).

### 1.2 The rule is enforced nowhere consistently (ask 5)

| Score producer | Uses engine? | Reachable finals | Defect |
|---|---|---|---|
| `simulate.js` main loop (CLI) | **yes** | 5-0..5-3, 6-4, 5-5, plus whatever the 100k-iteration cap freezes | Cap acts as an undesigned clock (≈25–50% of matches in sandbox); can freeze an illegal 5-4; `isMatchOver()` is dead code |
| `serve-cards.js simulateMatchWithEngine` (web Simulate) | **no** | legal set only, via a clamp | 21–30% draws (Monte Carlo) because both teams can score in one "round"; a transient 5-4 in ~33% of matches is silently pushed into extended play; can never end on the clock |
| `serve-cards.js simPlayoffMatch` | no | legal set **plus 6-5/5-6** | After three 5-5 re-sims, a coin flip adds a goal → 6-5 written to the bracket and copied into history |
| `/api/enter-score`, `/api/edit-match-stats` | no | **anything** | Only `Array.isArray` is checked; 7-7 or 12-0 persist; the client swallows HTTP 400 |
| `generate-history.js` (archive seeder) | no | 5-0..5-3, 6-4, **6-5**, 5-5, rarely 6-6 | Still carries the pre-fix "6-5 is terminal" rule |

Season 14 holds 6-5 ×3 and 5-6 ×2 in the league plus a 6-5 quarter-final game. Verification showed these came from an earlier revision of the web path (the rows lack the seeder's `homeIdx` field), so the seeder is not the culprit for season 14 — but it still emits 6-5 and must be fixed or archived.

There is no "5% clock" rule anywhere yet.

### 1.3 The physics engine is real, fast enough, and mis-configured

Measured on a sandbox copy (never on live data):

| Measurement | Value |
|---|---|
| Wall time per match, real `simulate.js` prep, 8 valid pairings | 2.1–13.4 s, median ≈7 s (my own 12-match run: median 12.6 s, max 15.7 s) |
| Iterations per match | 17.7k–100k, median ≈53k; ~7,400 iterations/s |
| Matches hitting the 100k cap with nobody on 5 | 2 of 8 (audit), 6 of 12 (my run) |
| Goals credited to a player on the **wrong** team | 20 of 56 (my run); 9 of 10 in the audit's probe with `[200,0]` starts; **0 of 20** with real starting positions |
| Per-player stats | Structurally broken: team shots keyed on half parity (kick-off team always 0), `passes.on/off` never filled, 11–203 saves per GK, 296 free kicks per team |

**Root cause of the attribution problem:** `league.json` gives every player `currentPOS: [200, 0]` — the goalmouth. The engine copies it to `originPOS` and resets everyone there after each goal, so most goals are deflections off defenders standing on their own line, and the scorer is `ball.lastTouch`. Assigning a real 1-1-2-2 formation in `simulate.js prepareTeam` (GK [200,0], CB [200,60], CM [120,150]/[280,150], ST [150,250]/[250,250]; the engine mirrors y for the second team) fixes it in six lines.

**What the engine gives us that the web path cannot:** per-iteration `players[].currentPOS`, `ball.position [x,y,z]`, `ball.ballOverIterations`, and an `iterationLog` with "Shot On/Off Target at X Position", "ball saved by", "penalty to:", "Goal Scored by". That is a complete replay trace — the foundation for honest highlights, shot maps, momentum bars and heat maps.

Two caveats for the trace: bench players carry the sentinel `currentPOS[0] === 'NP'`, and positions are sometimes 2-element and sometimes 3-element — normalise to 2-D.

### 1.4 Data integrity (ask 4 context)

- `history.seasons` = `[14, 15, 16, 17, 18, 15]`. Every writer uses `find(s => s.number === n)` and so lands on the first (populated) 15, but **five `build-site.js` loops iterate the whole array** (season list, results menu, coach "seasons coached" counters), so the duplicate and the empty shells are rendered today and would misrender a zeroed season 14 tomorrow.
- Season 15 (index 1) has 25/45 results but also a `playoffs` object with 13 games at 3-2 / 2-3 / 4-1 — a leftover of a pre-race-to-5 model, never producible by current code; its `coachSeasonStats` is `[]`, so **season-15 coach records were silently dropped** (`updateCoachSeason` only updates existing rows). The correct zeroed rows live in the duplicate at index 5.
- Empty shells 16–18 and the duplicate exist because `/api/start-new-season` has no completion gate and no dedupe: the Home page offers "Start Season 16" and the season page offers "Initialize Playoffs" while season 15 is 25/45 played (both seen in the live UI).
- `start-new-season` ages every player +1 **and** `develop-season` ages +1 → two years per season boundary; `develop-season` is not idempotent server-side.
- Rosters: 10 teams in season 15 all have ≥8 players; the five non-participating teams have 0/1/2/4/8 players. Starter flags are inconsistent (O Girr 2 starters, Red Digg 7, several teams with 2 captains or 2 GKs) and are **ignored** — the lineup is `players.slice(0, 6)`, so transferred players never play.
- `coach.career` exists on three teams (CLI test artefacts); `hallOfFame.coaches[Don].achievements` holds `{champion, season 14}`.
- `cards/` (147 static HTML pages) is stale, unserved and unlinked; the two `awards_season_14/15.html` files describe a different league ("Storm Chasers", "Neymar").

### 1.5 Server and frontend

- **No error boundary**: the entire API is one `async (req, res)` callback with one try/catch; any throw is an unhandled rejection, which on Node 24 exits the process — the real root of the "stale server" errors the last commit patched at two of 27 fetch sites.
- **Non-atomic writes**: 35 full-file `writeFileSync` rewrites of 100–280 KB JSON files; a crash mid-write corrupts the file.
- **Rebuild-on-write is inconsistent**: five mutating routes (simulate, enter-score, init-playoffs, calculate-awards, develop-season) never rebuild the SPA, so Results/Statistics go stale until an unrelated write.
- Reports are **not persisted** (`window._lastReport`; lost on refresh; every click re-rolls and re-bills the AI path). The AI path is one unstructured Haiku 4.5 call that receives *less* context than the local template engine and is parsed by hand.
- The 13-season archive is **never loaded** by the report generators, so rivalry/title/derby branches are dead text.
- **Stills and illustrations are random per render**: scene, moment type, every figure's skin/hair/build, crowd, even jersey numbers — the same match produces a different picture every click, and the same player looks different in every still. Facial detail is drawn at ~9 px head radius (invisible). A 5-match report is ~765 KB of un-gzipped SVG JSON.
- Three unrelated avatar systems: hash-deterministic busts in `cards.js` (dead for the SPA), random figures in stills, initials circles in the SPA.
- Accessibility: divs-as-buttons, no keyboard path, no focus styles, no reduced-motion, one 600 px breakpoint, 11-column tables overflow on phones. 44 `alert()` calls.

### 1.6 Local toolchain (corrected)

| Item | State |
|---|---|
| Node / npm | 24.14 / 11.9 — `node:test`, `--watch`, `--env-file`, `node:sqlite` (experimental warning) available |
| ffmpeg | 8.1.1 on PATH with `libx264`, `h264_nvenc`, `libvpx-vp9`, `libaom-av1` |
| Python 3.11 | Pillow 11.3, CairoSVG 2.9, moviepy, imageio-ffmpeg, matplotlib, Playwright 1.62 (Chromium present), transformers 5.9, accelerate |
| **torch** | **`2.12.0+cpu` — CUDA unavailable.** GPU RTX 5070 Ti Laptop 12 GB, driver 610.88 / CUDA 13.3. cu130 wheels (torch 2.14) exist for cp311/Windows; the cu128 index tops out at 2.11 (would downgrade). `diffusers` not installed. |
| Not installed | Ollama, ComfyUI, `diffusers`, any image model |
| Anthropic | `ANTHROPIC_API_KEY` in `.env`; SDK 0.80.0 (latest 0.123.0) |

---

## 2. Decisions taken where I would have asked (change any before implementation)

> **Registered by the operator on 2026-09-08:** D1, D2, D4, D6, D7, D8, D9, D10, D12, D13, D14 — default. D11 — default (the draw-rate drop is accepted). **D3 — changed:** playoff ties go to sudden-death overtime, not a penalty shoot-out. **D5 — the alternative:** the season-15 double aging is rolled back by one year. The rows below carry the decided text; the P0 plan gains Task 5b (overtime) and an amended Task 8 (age rollback) for the two changes.

| # | Decision | Default taken | Alternative |
|---|---|---|---|
| D1 | Score authority | **Physics engine on the web path**, `rules.js`-gated, with the rule-correct probabilistic model as explicit fallback (`method: 'engine' \| 'model'`, badge visible; "Simulate All" lets you pick per click) | Model-only (instant, no positions) |
| D2 | Clock-ended matches | Decided by **goal count**: 5% of matches draw `stopAt ∈ {0..8}` and end before the next goal once `g1+g2 ≥ stopAt`; `max(goals) ≤ 4` holds by construction; 4-4 is reachable. Clock draws earn 1 point like 5-5; a clock win (4-3) earns 3 | Iteration-based cap (rate depends on engine speed — rejected) |
| D3 | Playoff draws | **DECIDED 2026-09-08 (operator) — sudden-death overtime, replacing the shoot-out:** in a playoff elimination match a tie in total score (5-5, or a clock-ended draw) sends the teams into overtime and the next goal wins. The final score keeps growing (5-5 → 6-5 or 5-6; a k-k clock draw → (k+1)-k), the game carries `overtime: true` and `winner`; `isLegalFinal` accepts these only when told the game went to overtime. The clock applies to regulation only. Playoff stats persisted with `playoff: true` but **excluded from awards**. (The penalty shoot-out record originally chosen here was built in P0 Task 4 and is replaced by P0 Task 5b.) | Penalty shoot-out record (`shootout: [h, a]`) — the original default, now retired; "play on to 6" in playoffs only |
| D4 | Season 14 after reset | Kept as a **zeroed record** (membership + coach lineage preserved; UI loops fixed to hide 0-played seasons) | Roll `currentSeason` back to 14 and regenerate its schedule to replay both seasons in order |
| D5 | What the reset does **not** touch | **DECIDED 2026-09-08 (operator) — the alternative:** skills, ratings, HOF status/`seasonLeft`, `nonLfaTeams` stamps, rosters and coaches stay untouched, **but the double aging at the S14→S15 boundary is rolled back by one year.** Verified in git: between commit `083655f` (the last season-14 state) and `c3cd8c7` (the first season-15 state) every one of the 100 players then on a roster aged by exactly 2; coaches did not age at that boundary; players signed during season 15 and Hall-of-Fame entries that were already abroad before season 14 were aged once at most. So the reset script takes 1 year off exactly those 100 players, wherever they are now (89 rostered, 9 in the Hall of Fame, 2 on non-LFA teams), using the name list taken from `083655f`; nobody else changes. Observation, out of D5's scope: the same 100 players also gained 4 years inside season 14 (`ee7b108` → `083655f`, `currentSeason` 14 both times) — reported to the operator, not corrected | Keep the double-aged ages (the original default) |
| D6 | `cards/` | Regenerate with `node cards.js` after the reset (nothing serves it) | `git rm -r cards/` |
| D7 | Video highlights | In-browser canvas replay (0 deps) **plus** server MP4 via `@napi-rs/canvas` + ffmpeg, auto-embedded in the persisted report | MediaRecorder-only browser export (0 deps, manual, real-time) |
| D8 | Media coverage writer | Local template engine is the free default; **Claude Haiku 4.5 opt-in** writes only the subjective parts (headline, lede, interviews, look-ahead) against a JSON schema; `narrative.provider` and `model` live in `config.json` | Ollama gemma4:12b offline (worse prose, 25–40 s; add later as a 30-line provider if wanted) |
| D9 | Player identity | **Persist** an `appearance` record (with explicit `seed`) on every player/coach/HOF entry, seeded once from `hashStr(name)` so today's avatars do not change; one face renderer for avatars, HOF, stills, replay | Derive from name at render time (breaks on duplicate first names) |
| D10 | AI photos | **P3, opt-in behind `config.aiPhotos`**, separate "Press" strip; SVG stills and replay remain the record | Skip entirely |
| D11 | Draw rate | Accept the drop from 21–30% to **12–14%** that the goal-by-goal race produces (season 15 currently has 9 draws in 25). Knobs exposed as constants | Add a goalless-round hazard to keep more 5-5s |
| D12 | Home advantage | Implement in **both** paths (model: existing +0.3/−0.15; engine: small rating nudge in `prepareTeam`); `neutral` for SF/Final; per-stadium values in P4 | Engine path without home advantage |
| D13 | Persistence | JSON files + atomic tmp-rename; `node:sqlite` in reserve | SQLite now |
| D14 | Reports / media in git | Commit `data/reports/` and `data/narrative.json` (story memory); ignore `site/media/` | |

---

## 3. What to install (ask 1)

### 3.1 Required now

```bash
cd C:\Users\talay\Labornis\LFA
npm i @anthropic-ai/sdk@0.123.0
npm i @napi-rs/canvas@1.0.8
```

- `@anthropic-ai/sdk 0.123.0` (MIT): `client.messages.parse` + `jsonSchemaOutputFormat` from `@anthropic-ai/sdk/helpers/json-schema` (no zod needed). Verified on the registry. Model ids: `claude-haiku-4-5` (docs list a not-before retirement date of 2026-10-15), `claude-sonnet-5` as the next default. Cost per matchday report ≈ $0.005–0.012; a 45-match season ≈ $0.50 (Haiku) / $0.95 (Sonnet 5).
- `@napi-rs/canvas 1.0.8` (MIT): prebuilt `win32-x64-msvc`, `canvas.data()` returns raw pixels → piped as `-f rawvideo -pix_fmt bgra` into ffmpeg (`h264_nvenc -preset p1`, fallback `libx264 -preset ultrafast`). A 10-second 720p30 clip encodes in ~1 s. Verify pixel byte order once with a red-fill frame. Skip this package if you choose D7's alternative.

Also in `package.json`: `"test": "node --test"`. No other npm packages for P0–P2.

### 3.2 Gated — only if you want AI press photos (P3)

The torch on this machine is CPU-only; nothing GPU-related runs until this passes. Use a venv so the `whale_dashboard` transformers 5.9 environment is untouched. The cu**130** index is the one with Blackwell (sm_120) wheels at 2.12+; cu128 would downgrade to 2.11.

```bash
py -3.11 -m venv C:\tools\lfa-img
C:\tools\lfa-img\Scripts\pip install --index-url https://download.pytorch.org/whl/cu130 torch torchvision
C:\tools\lfa-img\Scripts\python -c "import torch;print(torch.cuda.is_available(), torch.version.cuda)"
```

That must print `True 13.0` (or similar). Then:

```bash
C:\tools\lfa-img\Scripts\pip install "diffusers>=0.40.0" transformers accelerate safetensors huggingface_hub
hf download black-forest-labs/FLUX.2-klein-4B
```

- **FLUX.2 [klein] 4B** — Apache-2.0, 4 steps, text-to-image **and** multi-reference editing in one model (the cheap character-consistency path: one canonical portrait per player, reused as a reference). bf16 ≈ 13 GB → use `pipe.enable_model_cpu_offload()`; the FP8 variant `black-forest-labs/FLUX.2-klein-4b-fp8` and `unsloth/FLUX.2-klein-4B-GGUF` (Q8 ≈ 4.3 GB) are the tighter fits (the GGUF loader had a reported shape-mismatch issue — prefer bf16+offload or FP8). Never bitsandbytes NF4 on sm_120/Windows. Speed on this laptop is **unmeasured** (3–5 s/image extrapolated from a desktop 5090) — run one image before batching 165.
- Fallback: `hf download Tongyi-MAI/Z-Image-Turbo` (Apache-2.0, better skin texture, no reference-edit model — img2img + fixed seed only).
- Cloud escape hatch, no GPU work: `pip install fal-client`; `fal-ai/flux-2/klein/4b/edit` ≈ $0.01 per 1024² image (≈ $2 per season).
- Rejected: FLUX.2 klein 9B (non-commercial, 15 GB FP8), Qwen-Image 20B (too slow at 12 GB), SD 3.5 Medium (NF4 path broken on this GPU), SDXL-Turbo (non-commercial), PuLID/InstantID/IP-Adapter FaceID (InsightFace research-only weights), per-player LoRAs (150 × ~1 h GPU).

### 3.3 Optional (not asked for; listed so a future session need not re-research)

| Item | Command | When |
|---|---|---|
| ESLint 10 + Prettier | `npm i -D eslint@10 @eslint/js prettier eslint-config-prettier` | P4, after `CSS()`/`APP_JS()` are split into real files (lints nothing useful before) |
| Ollama + gemma4:12b (offline prose) | `winget install Ollama.Ollama && ollama pull gemma4:12b` (7.6 GB) | Only if the template engine reads too dry; same JSON schema via Ollama's `format` param |
| kokoro-js 1.2.1 (radio commentary TTS, Apache-2.0, CPU) | `npm i kokoro-js@1.2.1` | Only if voiced highlight clips are wanted |
| Self-hosted fonts Oswald (wordmark) + Tourney (kit numbers), SIL OFL | download from fonts.google.com into `site/media/fonts/` | League identity polish; serve via static route, do not base64 into `index.html` |
| Wan2.2-TI2V-5B via ComfyUI (cinematic 5-s cutaways) | ComfyUI + ComfyUI-GGUF + `QuantStack/Wan2.2-TI2V-5B-GGUF` | **Not recommended**: 2–8 min per clip on 12 GB and it cannot reproduce the actual goal; decoration only |
| GSAP 3.15 (free licence) | vendor `gsap.min.js` + `MotionPathPlugin.min.js` | Only for choreographed SVG action scenes; the replay uses plain Canvas2D |
| uPlot 1.6.32 (22 KB) or Chart.js 4.5.1 (70 KB) | vendor one, not both | Season trend charts, if wanted |

Rejected on evidence: PixiJS/Phaser/p5/Three/Rive/Lottie (100–350 KB gz to animate 13 dots), Remotion (React + company licence), `ffmpeg-static` (bundles 6.1 < the 8.1 on PATH), `fluent-ffmpeg` (archived), `write-file-atomic` (engines require Node 24.15), better-sqlite3/sql.js (node:sqlite exists), Vite/hono/fastify/zod/Electron/Tauri/pkg/SEA, LTX-2.x and HunyuanVideo (do not fit 12 GB), CogVideoX-2B (15 min per clip), AnimateDiff (SD1.5, 512², no identity).

### 3.4 Claude Code setup for the LFA repo (files to create at implementation time; nothing to install)

Already available in this environment and **not** to be re-installed: `frontend-design`, `design` (canvas), `dataviz`, `artifact-design`, `playground`, the Playwright plugin, `superpowers` (brainstorming / TDD / debugging), `code-review`, `huggingface-*` and `hf` CLI skills. No sports-journalism skill exists anywhere; the one "football match report" skill found scrapes WhoScored and is irrelevant.

- `LFA/.claude/settings.json` — PostToolUse hook `node "$CLAUDE_PROJECT_DIR/.claude/hooks/post-edit.mjs"` that runs `node build-site.js` after edits to `build-site.js`/`serve-cards.js`/`cards.js`/`data/*.json` and `node --test` after edits to `engine/`, `simulate.js`, `rules.js`, `tests/`. (Create `tests/rules.test.js` first or the hook errors.)
- `LFA/.claude/skills/lfa-match-report/SKILL.md` (≤150 lines) — house style, race-to-5 vocabulary ("went to six", "shared the points at 5-5", "timed out at 3-2", "saved match point"), the report JSON schema (appendix B), storyline hooks.
- `LFA/CLAUDE.md` addendum — the authoritative rule; "web simulate routes through the engine"; no frameworks / no new deps / CommonJS / Node 24; never hand-edit `site/index.html`; verification commands; data invariant "exactly one `history.seasons` entry per number".
- `.gitignore` additions: `site/media/`, `~*.DDF`, `test-output.txt`.
- Optional plugins: `claude plugin install modern-web-guidance@claude-plugins-official --scope user` (vanilla-platform guidance); `npx skills add heygen-com/hyperframes` (HTML→MP4 renderer, Apache-2.0) as an alternative to `@napi-rs/canvas` if you prefer authored HTML highlight packages; `danjdewhurst/story-skills` for a story-bible format under `docs/lore/`.
- Rejected: ffmpeg/SQLite MCPs (ffmpeg is on PATH, node:sqlite is built in), ComfyUI MCP, Replicate/fal/Gemini image MCPs (only if you abandon local generation; Replicate's is `claude mcp add replicate https://mcp.replicate.com/sse --transport sse --scope user`), Remotion, game-engine plugins, hookify.

---

## 4. The plan by phase

Effort is for a solo developer working with Claude Code. Each phase ends with an acceptance command.

### P0 — Truth first: rules, reset, persistence, safety (no installs, ≈4 days)

1. **Checkpoint commit first.** `git add data/history.json data/league.json data/schedule.json site/index.html && git commit -m "checkpoint: pre-stats-reset (S14 complete, S15 25/45, HOF 22/2)"`. HEAD currently lacks the Hall of Fame, the roster trades and the 25 played matches; the working tree is the only copy. Do not normalise CRLF in the same commit. Also `Copy-Item data -Recurse data.bak-2026-09-03` outside git.
2. **`rules.js`** (pure CommonJS, ~40 lines) — see section 5. Used by `serve-cards.js` (simulate, playoffs, enter-score, edit-match-stats), `simulate.js`, `generate-history.js`.
3. **Web model made rule-correct**: replace the 50-round loop + clamp in `simulateMatchWithEngine` with `raceScore(p1/(p1+p2))`; add a `neutral` argument; persist `clockEnded`/`extended` on the match.
4. **Playoffs**: delete the coin flip; any draw → `shootout()`; store `winner` on every game; QF/SF/Final decide on `result.winner`; render `(4-3 pens)` beside the score.
5. **Manual entry and stats editor**: integer coercion + `isLegalFinal` → HTTP 400 with the rule text; client inputs `max=6`, surface the 400.
6. **CLI `simulate.js`**: delete dead `isMatchOver`; add the whistle (`clockStop()` from `rules.js`; `stopAt = 0` → random iteration cap 3k–15k so a 0-0 clock match still has a trace); loop guard `while (iteration < MAX_ITERATIONS || !isLegalFinal(ko, st))` with the cap raised to 300k (a cap hit is persisted as `method: 'engine-capped'`, never counted as a clock-out); fix `parseInt(argv[3]) || 1` so team index 0 is legal; **apply the formation fix in `prepareTeam`** and re-measure 20 sandbox matches (attribution %, iterations, cap hits, wall time) before P1 wires the web path.
7. **`generate-history.js`**: paste `raceScore`; move it and `schedule.js` under `scripts/archive/` with a guard that refuses to run when `data/history.json` exists (both clobber live data).
8. **Reset script** `scripts/reset-s14-s15.js` — section 6. Dry-run on a fresh copy of `data/`, diff, run once in the repo, `node build-site.js`, `node cards.js`, commit as its own revertable commit, delete the script.
9. **Render-loop fixes** so the reset looks right: season list / results menu skip seasons with no results; coach "seasons coached" counts only rows with `played > 0`.
10. **Season-boundary guards**: `/api/start-new-season` → 400 unless `schedule.awards` exists, 400 if the season number already exists, archive `data/seasons/<n>.schedule.json` before overwriting, delete its `age++` loop (aging lives only in `develop-season`), write `league.json` last and null-guard `t.coach`; `/api/develop-season` sets `season.developed = true` and 400s on repeat; `updateCoachSeason` creates rows on miss.
11. **Server safety**: rename the handler body to `async function handle(req, res)` and wrap `createServer((req, res) => handle(req, res).catch(e => jsonRes(res, {error: e.message}, 500)))`; `process.on('unhandledRejection', console.error)`; `writeJSON` → write `file + '.tmp'` then `fs.renameSync` (atomic on NTFS, verified); wrap `decodeURIComponent` in the static handler; one `api(url, body)` client helper used at all 27 fetch sites.
12. **Identity as data**: `scripts/seed-appearance.js` writes `appearance = {seed, skin, hair, hairColor, style, build, beard, face, heightMod, eyeColor, number}` for all rostered, HOF and non-LFA players and a coach subset, seeded from `cards.js hashStr(name)` so nothing changes visually today; `ensureAppearance(p)` on miss for future intake (seed by `name|team`); `generatePlayerAvatar`, `generateCoachAvatar` and `generateMatchStill.person()` read the record; one `renderHead` lifted into `lib/faces.js` and inlined into `APP_JS` so `.profile-avatar` and HOF cards stop showing initials.
13. **Deterministic stills**: `mulberry32(hash("${season}-${md}-${home}-${away}-${idx}-${attempt}"))` replaces `Math.random` in `generateMatchSVG`/`generateMatchStill`; real scorer/assister/GK names into `person()`; GK by `position === 'GK'`; moment types derived from `goalEvents` (penalty → shot at the spot, missed → save, ≥8 goals → celebration); delete the invisible film-grain animation; `hexLum` contrast fallback for dark-primary teams; `headR` 0.085 → 0.115 and hero figure 105 → 140 so the facial code becomes visible; crowd 230 → ~80 shapes.
14. **Persist reports**: `POST /api/generate-report/<md>` writes `data/reports/<season>/md<NN>.json` (pictures included), `GET /api/report/<md>` serves it, `POST` regenerates only with `force`; the client route fetches GET first. gzip `jsonRes` when `accept-encoding` allows (765 KB → ~80 KB).

**Acceptance:** `node --test` green (legal-set enumeration; 1e5 `raceScore` samples all legal, clock rate 5% ± 1.5 excluding capped, 4-4 clock-outs occur, draw rate 10–16%; every completed score in `schedule.json`/`history.json` passes `isLegalFinal`); `curl -X POST /api/enter-score/1/0 -d '{"score":[6,5]}'` → 400; reset asserts pass (45 pending / 0 completed, standings sum to 0, no `coach.career`, no achievement ≥ 14, `seasons.map(number) = [14, 15]`); the same still renders byte-identically twice.

### P1 — Engine on the web path, trace, replay, MP4 highlights (≈4 days; needs `@napi-rs/canvas`)

1. `simulate.js` gains `--json`: prints exactly **one JSON line** (`{score, clockEnded, extended, goalEvents:[{scorer, assister, team, og, iteration}], goalTraces, timeline, iterations}`), suppresses all other output (`if (!JSON_MODE)`), and **writes nothing** — the route owns `schedule.json`/`history.json` writes. All persistence moves out of the CLI into `runMatch()`; the CLI stays under `require.main === module`.
2. Determinism: at the top of the child process `Math.random = mulberry32(seed)` with `seed = hash("${season}-${md}-${home}-${away}-${attempt}")` stored on the match; a match replays bit-for-bit (the engine uses only `Math.random`, verified).
3. Trace: a 150-slot ring buffer per iteration `{it, ball:[x,y], ko:[[x,y]×6], st:[[x,y]×6]}` (normalised 2-D; `'NP'` bench sentinel skipped); on "Goal Scored by" copy ring + 30 post-goal frames into `goalTraces[]` (~25 KB/goal; max 10 goals/match); parse `iterationLog` into an ordered `timeline` `[{i, type: goal|shot_on|shot_off|save|penalty|sub, team, player, x, y}]`. Own goal = `lastTouch.teamID ≠ crediting team` → credited "OG".
4. Route: `execFile(process.execPath, ['simulate.js', homeIdx, awayIdx, '--json', ...(neutral ? ['--neutral'] : []), '--seed', seed], {cwd: __dirname, timeout: 60000, maxBuffer: 8 << 20})`; names resolved to indices via `league.teams.findIndex`; parse the last stdout line; on throw/timeout/un-fieldable roster fall back to `raceScore` with `method: 'model'`. A one-line promise chain serialises writes; "Simulate All" may run the 5 children in parallel (≈13 s vs ≈35 s). Playoffs use the same path with `neutral` for SF/Final.
5. Stats policy: engine supplies score, scorers/assists, `clockEnded`, traces, timeline; `genPlayerStats` keeps supplying shots/passes/tackles/saves (engine numbers are structurally broken); `goals/assists` in player stats forced equal to `goalEvents` so awards stay consistent. **Player of the Match** = argmax grade (tiebreak goals+assists+saves) persisted as `match.potm`.
6. **Canvas replay** in `APP_JS` (~120 lines): `<canvas width=400 height=600>` per goal, pitch from `pitch.json`, 12 dots in kit colours with numbers from `appearance`, ball, linear interpolation at 10 iterations/s (knob), play/pause/`<input type=range>` scrub, race-to-5 state badge (MATCH POINT when a side is on 4, DEUCE at 4-4, CLOCK when clock-ended). `prefers-reduced-motion` pauses it. Optional browser export via `canvas.captureStream(30)` + `MediaRecorder` (WebM).
7. **Server MP4** `lib/highlights.js` (~60 lines): same drawing functions on a 1280×720 `@napi-rs/canvas`, plus scoreboard, clock (iteration index → synthetic minute), "REPLAY" wipe and lower-third with scorer/assister; frames piped to `ffmpeg -f rawvideo -pix_fmt bgra -s 1280x720 -r 30 -i - -c:v h264_nvenc -preset p1 -pix_fmt yuv420p` (fallback `libx264 -preset ultrafast`); one clip per match concatenating its goals (~1–2 MB, ~1 s render), generated on demand by the report route and cached under `site/media/s<season>/md<n>/<idx>-highlights.mp4`, referenced by URL (never base64). Static handler gains `.svg/.png/.webp/.webm/.mp4` MIME types and `Cache-Control: public, max-age=31536000` for `/media/`.
8. **Freshness**: `build-site.js` emits `<script>/*__DATA__*/</script>`; `GET /` string-replaces it with fresh `league/history/config/prefs` JSON at request time; delete `rebuildSite`/`rebuildSiteNow` and the 18 `execSync` sites.
9. **Matchday UX**: `#season` lands on the first matchday with a pending match; `simulateMatch` replaces its own card from the response (no page re-render, no scroll jump, CSS reveal) with a per-card progress state sized for a 20-s worst case; "Simulate All" shows N/5 progress and ends with "Next: Matchday N+1 →"; `lineup(team)` helper (starters first, fall back to first six) used everywhere the six are chosen; captain = `team.captain` if rostered else first starter.

**Acceptance:** 20 web-engine matches, all `isLegalFinal`, each carrying `method`, `goalTraces` and a replayable seed; replaying a match with the same seed reproduces its score and scorers; one MP4 renders under `site/media/` and plays in the report; `GET /` shows a just-simulated result without a rebuild.

### P2 — Media coverage with memory (≈4 days; needs the SDK bump)

1. Load `hist = dedupeByNumber([...archive.archivedSeasons, ...history.seasons])` once in the report route and pass it to **both** engines — this alone lights up the dead `isDerby` (≥4 meetings), `titlesFor`, `mostDecorated` and "champions in S3, S7" branches with zero template changes.
2. Hoist `h2h/form/streak/isDerby/titlesFor/standingsContext/reigningChamp` out of `generateLocalReport` into module-scope pure functions; add `buildReportContext(matches, standings, league, hist, schedule, md)` → per match `{h2h, derby, form, streaks, titles, raceStates, interviewee, threadsTouched, persona, lastTwoQuotes}`; both writers consume it (also fixes the home-only draw interviews).
3. Fix the three template bugs in place ("number one" branch order; adjective from goal difference — narrow 1 / convincing ≥2 / emphatic ≥4; matchdays remaining = `matchdays.length − md`); seed `pick()` with `mulberry32(season*100+md)` so a regenerated local report is identical unless data changed; add the race-to-5 vocabulary.
4. **`data/narrative.json`** — only what cannot be recomputed: `personas[name] = {role, team, traits: [2 of 12, chosen by md5(name); coach.style maps to a default trait], quotes: ring of last 8 {season, md, q, a}}` and `threads[id] = {type: title-race | streak | rivalry | golden-boot | hot-seat | debut | drought | comeback, subjects, state, opened, updated, facts, resolvedBy}`. `deriveThreads(schedule, hist, md)` is pure and re-run every matchday (streak ≥3, leader change, gap ≤2 pts after MD5, top scorer within 1 goal, coach ≤1 win in 4, final rematch, first 6-4 comeback, "can clinch with a win", wooden-spoon maths); the file stores only open/resolved state and facts already narrated so the writer can say "the run we flagged on MD3 ended tonight". A ~40-line **storylet picker** (`{id, when(state), weight, text(state), once}`) replaces the 4-template lede and 5-template look-ahead pools (appendix C has samples). `/api/trade-player-away` appends a "departure" fact.
5. **Claude path** (`generateAIReport` rewrite, ~40 lines net): `client.messages.parse({model: config.narrative.model, system: [{type:'text', text: lore + rule vocabulary + voice rubric, cache_control: {type:'ephemeral'}}], messages: [stable → volatile: personas + quotes → open threads → context → match data], output_config: {format: jsonSchemaOutputFormat(schema)}})`. Ask **only** for headline, subheadline, lede, per-match title + keyMoment + interviews, look-ahead (≈60% less output, ≈$0.005/call); body, MOTM and by-the-numbers stay local and factual. After parse: assert `matchReports.length === matches.length`, re-key by `(home, away)` before zipping pictures, check `stop_reason !== 'max_tokens'`, **validate every player/coach name against the roster** before persisting quotes, log raw text to `.ai-error.txt`, retry once, then local fallback. Feed `keyMoment` into the still caption so prose and picture agree. Assert `usage.cache_read_input_tokens > 0` on the second call before believing the cache helps (today's prompt is below the cacheable minimum).
6. **Previews and press conferences**: `GET /api/preview/<md>` (form, h2h, derby tag, stakes line, key-player chips, coach styles, one question per coach) rendered in the pending-matches branch. **Retrospective**: `/api/calculate-awards` also writes `data/reports/<season>/season.json` (champion story, awards, thread resolutions, records vs the archive — e.g. the archive goals-for record is 33 by Concinia Girr in S10) rendered under the final-winner branch. **Awards race** table mid-season by running the awards aggregation on the in-progress season. **HOF ceremony** at rollover (career totals from the archive, best season, trophies, retirement template).
7. Hygiene: `textContent`/escape for model-written text (not `innerHTML`); pass season/md explicitly to `generateMatchStill` instead of tagging live schedule objects.

**Acceptance:** `GET /api/report/<md>` survives a server restart; the same local report regenerates identically; a Claude report validates against the schema and its interviewees all exist in `league.json`; a preview renders for a pending matchday; a rivalry line appears for a pairing with ≥4 archive meetings.

### P3 — AI press photos with locked identity (≈3 days; gated on section 3.2)

1. Gate: venv + cu130 torch + `torch.cuda.is_available() == True`; run **one** klein image and record seconds/image before anything else.
2. Extend `appearance` with `look = {seed, prompt, portrait}`; the prompt is a deterministic sentence built by ~15 lines of JS from the same fields the SVG uses ("28-year-old, deep brown skin, short black hair, stocky build, number 9") — useful to the text writers today even without images.
3. `scripts/gen-portraits.py` (~60 lines, one-off): `Flux2KleinPipeline` bf16 + `enable_model_cpu_offload()` (or the FP8 checkpoint), 768², 4 steps, `generator = manual_seed(look.seed)` → `site/media/portraits/<slug>.png` (~165 images, ~15 min once). Portraits replace initials on profile/HOF cards with the SVG head as fallback.
4. `scripts/gen-press.py`: called from the report route only when `config.aiPhotos === true`, one job per match (1–2 shots): `pipe(action_prompt from keyMoment + hex kit colours, image=[portrait, kit_swatch], generator=seed_from(season, md, home, away, k))`. Kit swatch = 256² PNG of team colours rendered from the existing SVG via CairoSVG. Keep ≤2 named players per frame (identity drifts beyond that). URLs persisted in the report; shown in a separate "Press" strip.
5. Cloud switch: same job JSON to `fal-ai/flux-2/klein/4b/edit` behind `config.imagegen.backend`.

**Acceptance:** the same player renders recognisably the same across 5 portraits/shots; regeneration with the same seed is identical; nothing in P0–P2 depends on this phase.

### P4 — Gameplay + hygiene (≈2–3 days)

- **Gameplay on existing fields**: per-stadium home advantage (`team.stadium` exists on all 15) with `neutral` for SF/Final; last-5 form momentum ±0.03 per net win and a form strip on standings; derby tags from shared name prefixes (O Girr/O Torn/O Rell/O Labornis City, Puzi ×2, A C Π ×3) + 13-season h2h with a manual override list in `config.json`; `init-playoffs` qualifiers = min(8, largest power of two ≤ team count) (today `top8[7]` crashes 4–7-team seasons); playoff stats into `updateHistory` with `playoff: true`; HOF champion achievements for players via `season.champion === fromTeam` (the `s.teams` snapshot the code looks for never existed); roster validation at `start-new-season` (<6 players / no GK / captains ≠ 1 → 400) plus ~20-line youth intake reusing the new-team generator so the four shredded teams can rejoin; fatigue via the unused `fitness` field once real lineups exist.
- **Accessibility/responsive (mechanical)**: nav/cards/rows → `<a href="#route">`, actions → `<button>`, global `:focus-visible`, one document keydown (Esc closes overlays, `[`/`]` prev/next matchday, `s` simulates next pending), `aria-live` toast replacing the 44 `alert()`s, `prefers-reduced-motion` pauses SMIL, every `table.stats` wrapped in an `overflow-x:auto` container, `#main{overflow-x:clip}`, goal lists single-column and the matchday nav scroll-snapped under 600 px; verify at 375 px with the installed Playwright.
- **Source split (no bundler)**: move `CSS()`/`APP_JS()` bodies into `site-src/style.css` and `site-src/NN-*.js` (real Unicode, no `\u{...}` escapes); `build-site.js` concatenates (~15 lines, byte-identical output proven by diffing `index.html`); cut `serve-cards.js` on its section comments into `lib/illustrations.js`, `lib/reports.js`, `lib/highlights.js`, `rules.js`; then ESLint recommended + Prettier; CSS-variable sweep (97 hex literals outside `:root`, 156 inline styles) so a light theme is one block later.
- **Dev loop**: `LFA.bat` → foreground `node --watch-path=./serve-cards.js --watch-path=./lib --watch-path=./rules.js --env-file=.env serve-cards.js` (watching only code, never `data/`, or the server restarts itself on every simulate); drop `dotenv` and the `taskkill /im node.exe`.
- **Home dashboard**: "Season 15 · next: Matchday 6 (2/5 played) → Simulate", top-5 table, top scorer, last-5 form strip, awards race; Edit/Preferences/Skill Shop/HOF into a nav overflow; icon buttons get text at ≥600 px.
- **Match centre** page per match: timeline ticker with race-to-5 states, Opta-style stat card + POTM, shot map + xG-lite (3–4 distance/angle buckets over the timeline), 20-window momentum bar from ball territory, heat-map grid per player (8×12 counts persisted, not raw traces), replay and clip.

**Acceptance:** keyboard-only navigation of a matchday; no horizontal scroll at 375 px; `npx eslint .` clean on recommended rules; `node --test` still green after the split with a byte-identical `index.html`.

---

## 5. Rules specification (`rules.js`)

Legal final scores: `5-0, 5-1, 5-2, 5-3` (first to 5), `6-4` (after 4-4, first to 6), `5-5` (draw), and any score with `max(goals) ≤ 4` when the clock ends the match (~5%). `5-4`, `6-5`, `6-6` and anything above 6 are never final.

```js
// rules.js — pure, CommonJS, no deps
const CLOCK_RATE = 0.05           // share of matches ended by the clock
const randInt = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1))

function isLegalFinal(a, b) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false
  const hi = Math.max(a, b), lo = Math.min(a, b)
  if (hi <= 4) return true                 // clock-ended
  if (hi === 5) return lo <= 3 || lo === 5 // first-to-5 win, or 5-5 draw
  return hi === 6 && lo === 4              // extended win
}

// Whistle: Infinity = goal-terminated match; 0..8 = total goals after which the clock ends it.
function clockStop(rnd = Math.random) { return rnd() < CLOCK_RATE ? randInt(rnd, 0, 8) : Infinity }

// Goal-by-goal race. pHome = p1 / (p1 + p2) from the existing scoreProb().
function raceScore(pHome, rnd = Math.random) {
  const stopAt = clockStop(rnd)
  let h = 0, a = 0, ext = false
  for (;;) {
    if (h + a >= stopAt) break             // whistle checked BEFORE the next goal ⇒ max ≤ 4 by construction
    if (rnd() < pHome) h++; else a++
    if (h >= 4 && a >= 4) ext = true
    if (h === 5 && a === 5) break
    if (!ext && (h >= 5 || a >= 5)) break
    if (ext && (h >= 6 || a >= 6)) break
  }
  return { score: [h, a], clockEnded: h < 5 && a < 5, extended: ext }
}

// Playoff tiebreak: 5 kicks each at 0.75, then sudden death. Score is kept; winner is 0 (home) or 1 (away).
function shootout(rnd = Math.random) {
  const k = [0, 0]; let round = 0
  while (round < 5 || k[0] === k[1]) { for (const s of [0, 1]) if (rnd() < 0.75) k[s]++; round++ }
  return { kicks: k, winner: k[0] > k[1] ? 0 : 1 }
}
module.exports = { isLegalFinal, raceScore, shootout, clockStop, CLOCK_RATE }
```

Engine path: the whistle is the same `clockStop()`; `stopAt = 0` becomes a random iteration cap (3k–15k) so a 0-0 match still has a trace; the safety cap (300k) is a separate outcome (`method: 'engine-capped'`, re-run with `attempt + 1`) and never counted as a clock-out.

Monte Carlo of `raceScore` with the current `scoreProb` inputs (600k trials): draws 12–14%, clock-outs 5.0%, zero illegal finals. The current web model: draws 21–30%.

Tests (`tests/rules.test.js`, `node:test`): enumerate the legal set; reject 5-4 / 6-5 / 6-6 / 7-x / negatives / non-integers; 1e5 samples all legal; clock rate 5% ± 1.5; 4-4 clock-outs occur; draw rate 10–16%; `shootout` always yields a winner; every completed score already in `data/` passes.

---

## 6. Reset specification for seasons 14 and 15 (ask 4)

One-off `scripts/reset-s14-s15.js` (~40 lines, assert block as code), run on a fresh copy of `data/` first, diff attached to the commit, then once in the repo after the checkpoint commit, then deleted.

**history.json**

| Path | Action |
|---|---|
| `seasons[1].coachSeasonStats` | **First** copy the 10 zeroed rows from `seasons[5].coachSeasonStats` (the only correct season-15 coach roster) |
| `seasons` | Keep `[seasons[0], seasons[1]]` (14, 15); drop the shells 16–18 and the duplicate 15 |
| per season `standings[*]` | Zero `played, won, drawn, lost, gf, ga, points` **in place** — keep the team lists (S14 has Kiel Torn + L. B. Rann; S15 has Kvarianus Bogues + O Girr) |
| `matchResults` | `[]` |
| `playoffs` | `null` (kills the orphan 3-2 bracket) |
| `playerSeasonStats` | `[]` |
| `coachSeasonStats[*]` | Zero `played, won, drawn, lost, points`; keep `team, coach, style, rating` (the only record of who coached whom in S14) |
| `awards`, `champion`, `guyKilneTrophy` | `null` |
| `currentSeason` | stays 15 |

**schedule.json** — every one of the 45 matches → `{status:'pending', score:null, method:null, playerStats:null, playerGrades:null, goalEvents:null}`; delete `playoffs` and `awards` if present; `season` stays 15.

**league.json** — delete `teams[i].coach.career` (three CLI artefacts); filter `hallOfFame.players[*].achievements` and `hallOfFame.coaches[*].achievements` to `season < 14` (removes Don's dangling S14 title). **Not touched:** rosters, coaches, ages, skills, ratings, `starter`/`captain` flags, HOF `status`/`seasonLeft`, `nonLfaTeams`, `preferences.startingSeason = 14`.

**Then:** `node build-site.js` (the SPA embeds history/league), `node cards.js` (regenerates the stale `cards/` pages from the zeroed data), `rm -rf data/reports/14 data/reports/15` once P0 persistence exists, commit.

**Self-check asserts:** 45 pending / 0 completed; all standings sum to 0; `seasons.map(s => s.number)` equals `[14, 15]`; no `coach.career`; no achievement ≥ 14; S15 `coachSeasonStats.length === 10`.

**UI consequence handled in P0 step 9:** season lists skip seasons with no results; coach "seasons coached" counts only `played > 0` rows — otherwise the zeroed season 14 shows as "In Progress — 1st: X (0 pts)" and every coach shows two seasons coached with zero matches.

---

## 7. Graphics and media design (ask 2)

**Principle:** every visual is a deterministic view over data the simulation actually produced, and every person is drawn from one persisted appearance record. The replay is the truth; anything generative is a "press photo", framed as such.

| Surface | Source of truth | Renderer | Phase |
|---|---|---|---|
| Avatar / HOF face / profile | `appearance` record | `lib/faces.js` (SVG), inlined into the SPA | P0 |
| Match stills (2 per match, "photographs") | `goalEvents` + seed `${season}-${md}-${home}-${away}-${idx}-${attempt}` | existing procedural SVG, now seeded, named, larger heads | P0 |
| Animated illustration | same seed | existing SMIL SVG | P0 |
| Goal replay (tactical cam) | `goalTraces` from the engine | Canvas2D in the SPA, 10 it/s, scrub, state badge | P1 |
| Highlight clip (MP4, auto-embedded) | same traces + timeline | `@napi-rs/canvas` → ffmpeg NVENC/x264; scoreboard, clock, lower-third, "REPLAY" wipe | P1 |
| Match centre graphics | `timeline` | SVG shot map + xG-lite, momentum bar, heat-map grid, Opta card, POTM | P4 |
| Press photos | `appearance.look` + kit swatch | FLUX.2 klein 4B, cached PNGs under `site/media/` | P3 (gated) |
| Media coverage | `buildReportContext()` + `narrative.json` | local template engine (free, deterministic) or Claude structured outputs (opt-in, persisted) | P2 |
| Radio commentary (optional) | timeline states | kokoro-js → WAV → ffmpeg mux | optional |

Race-to-5 gives the presentation an identity conventional football lacks: an explicit **MATCH POINT** state (a side on 4, opponent below 4), **DEUCE** at 4-4 ("play to six"), **CLOCK** for the 5% timed-out finishes — used on the scoreboard, in the ticker, in the highlight chrome and in the vocabulary the writers use.

Media coverage content model (appendix B has the schema): matchday report = headline, subheadline, lede, per match {title, keyMoment, body (local, factual), interview (2 Q&A with a persona-consistent voice), stills, replay/clip}, man of the matchday, by the numbers, look-ahead; plus pre-match previews with a press-conference question per coach, mid-season awards race, end-of-season retrospective and HOF ceremony. Storylines are derived threads with memory (title race, streaks, rivalries from the 13-season archive, golden-boot race, hot seat, debut, drought, comeback), so a quote on matchday 7 can refer to what the same coach said on matchday 3.

---

## 8. Architecture, gameplay, UI/UX — prioritised list (ask 3)

| Priority | Item | Effort | Phase |
|---|---|---|---|
| 1 | Error boundary + atomic writes + `api()` helper (fixes the "stale server" class) | S | P0 |
| 2 | Season-boundary guards + single aging + create-on-miss coach stats | S | P0 |
| 3 | Persisted reports; deterministic stills; one face renderer | S/M | P0 |
| 4 | Freshness injection (delete rebuild-on-write) | S | P1 |
| 5 | Land on next pending matchday; in-place card update with progress; "Next matchday →" | S | P1 |
| 6 | `lineup()` helper + captain rule (starter flag is dead today; transfers never play) | S | P1 |
| 7 | Home dashboard replacing the launcher grid | S | P4 |
| 8 | a11y + keyboard + toast + responsive tables | S | P4 |
| 9 | Match centre (timeline, stat card, POTM, shot map, momentum) | M | P4 |
| 10 | Source split + ESLint + CSS-variable sweep (enables a light theme) | M | P4 |
| 11 | Per-stadium home advantage, form momentum, derby tags, playoff qualifiers, youth intake | S each | P4 |
| 12 | Team comparison / H2H view from the archive | M | later |
| Deferred, no trigger yet | cup competition, transfer budgets, manager career mode, morale model, SQLite migration, TypeScript, desktop packaging | | |

---

## 9. Risks and open points

- **The reset is destructive.** The checkpoint commit and the `data.bak` copy are the only undo. Season 14's narrative history and season 15's 25 valid results are discarded by design (patching six scores would still leave standings, awards and the never-recorded coach stats inconsistent).
- **Engine cost**: 2–15 s per match; "Simulate All" on five matches is ~15 s in parallel, ~40 s sequential. The progress UI is mandatory, and the fast model stays one click away.
- **Engine realism after the formation fix is unmeasured**; P0 step 6 re-measures before P1 wires the web path. Engine per-player statistics stay unused until someone calibrates them.
- **12 GB VRAM and Blackwell**: the klein timing is extrapolated; bf16 needs CPU offload; the GGUF loader had a reported issue; NF4 is broken on this GPU. Everything GPU-related is opt-in and isolated in a venv.
- **Haiku 4.5 retirement floor** (per the docs at research time: not before 2026-10-15): the model id lives in `config.json`; Sonnet 5 doubles the cost to ≈$1 per season.
- **Draw rate changes** from ~25% to ~13% — intended, but it changes the feel of a season; two constants control it.
- **Name collisions**: first-name-only rosters ("Tom", "Gregory") — the appearance seed uses `name|team` for new intake and an explicit persisted `seed` thereafter.
- **Deterministic pictures are bad forever if bad**: the `attempt` counter in the seed and the `force` regenerate path are the escape hatch.

**Next step after your review:** confirm or change the decisions in section 2 and run the section 3.1 installs (and 3.2 if you want press photos). I will then write the implementation plan (task-by-task, with tests) and start with P0.

---

## Appendix A — measurements

| Metric | Value | Source |
|---|---|---|
| Engine wall time, real prep, 8 matches | 2.1 / 2.7 / 3.7 / 5.4 / 8.8 / 12.4 / 13.0 / 13.4 s | audit sandbox |
| Engine iterations, real prep | 17.7k / 23.3k / 27.5k / 41.2k / 65.6k / 97.3k / 100k / 100k | audit sandbox |
| Engine, 12 matches full rosters | median 12.6 s, max 15.7 s; 6 capped; 20/56 wrong-team goals | my sandbox run |
| Attribution with real starting positions | 20/20 own-team, 0 GK goals | audit probe |
| Median gap between goals (stripped probe) | ~1,800 iterations | audit probe |
| Web model draw rate (200k trials per pairing) | 27.5% (75 v 69), 21.5% (80 v 64), 29.6% (72 v 72) | audit Monte Carlo |
| Proposed `raceScore` | draws 12–14%, clock 5.0%, 0 illegal in 600k | audit Monte Carlo |
| Season 14 score tally | 5-3 ×13, 5-5 ×9, 6-4 ×4, 5-1/5-2 ×3 each, 6-5 ×3, 5-6 ×2, … | data |
| Season 15 (25 played) | 5-5 ×9 (36%) | data |
| Report payload | ≈765 KB un-gzipped per 5-match matchday (stills 71.5 KB each) | audit |
| Haiku 4.5 per report / per season | ≈$0.0105 / ≈$0.47 (Sonnet 5: $0.021 / $0.95) | pricing docs |

## Appendix B — report JSON schema (shared by `serve-cards.js`, `SKILL.md`, tests)

```json
{
  "type": "object", "additionalProperties": false,
  "required": ["headline", "subheadline", "lede", "matchReports", "lookAhead"],
  "properties": {
    "headline": {"type": "string"},
    "subheadline": {"type": "string"},
    "lede": {"type": "string"},
    "matchReports": {"type": "array", "items": {
      "type": "object", "additionalProperties": false,
      "required": ["home", "away", "title", "keyMoment", "interview"],
      "properties": {
        "home": {"type": "string"}, "away": {"type": "string"},
        "title": {"type": "string"}, "keyMoment": {"type": "string"},
        "interview": {"type": "object", "additionalProperties": false,
          "required": ["interviewee", "role", "team", "questions"],
          "properties": {
            "interviewee": {"type": "string"}, "role": {"type": "string", "enum": ["player", "coach"]},
            "team": {"type": "string"},
            "questions": {"type": "array", "items": {"type": "object", "additionalProperties": false,
              "required": ["q", "a"], "properties": {"q": {"type": "string"}, "a": {"type": "string"}}}}
          }}
      }}},
    "lookAhead": {"type": "string"}
  }
}
```

Body paragraphs, man of the matchday and by-the-numbers are generated locally from the data and are not part of the model's output. (Structured outputs forbid `minimum`/`maximum`/`minLength`; `additionalProperties` must be `false`.)

## Appendix C — sample storylets and traits

Traits (2 per persona, picked by hash): blunt, deflector, optimist, pessimist, statistician, romantic, rival-obsessed, mentor, showman, stoic, hothead, diplomat.

```js
const storylets = [
  { id: 'title-race-tight', when: s => s.md >= 5 && s.gapTop2 <= 2,
    text: s => `${s.leader} lead by ${s.gapTop2 === 0 ? 'nothing but goal difference' : s.gapTop2 + ' point' + (s.gapTop2 > 1 ? 's' : '')} with ${s.remaining} to play.` },
  { id: 'streak-ended', when: s => s.thread('streak').resolvedTonight,
    text: s => `The ${s.thread('streak').count}-match run we flagged on Matchday ${s.thread('streak').openedMd} is over.`, once: true },
  { id: 'deuce-comeback', when: s => s.match.extended && s.match.winnerTrailedAt('3-4'),
    text: s => `${s.match.winner} came back from 3-4 to win it at six.` },
  { id: 'clock-out', when: s => s.match.clockEnded,
    text: s => `Neither side reached five: the clock called it at ${s.match.scoreText}.` },
  { id: 'derby-h2h', when: s => s.match.derby, weight: 2,
    text: s => `Meeting number ${s.h2h.meetings} between these two, and ${s.h2h.leader} still hold the edge.` }
]
```

## Appendix D — files this plan touches

New: `rules.js`, `tests/rules.test.js`, `scripts/reset-s14-s15.js` (temporary), `scripts/seed-appearance.js` (temporary), `lib/faces.js`, `lib/highlights.js`, `data/narrative.json`, `data/reports/…`, `.claude/settings.json`, `.claude/hooks/post-edit.mjs`, `.claude/skills/lfa-match-report/SKILL.md`, later `site-src/`, `lib/illustrations.js`, `lib/reports.js`, `scripts/gen-portraits.py`, `scripts/gen-press.py`.

Modified: `serve-cards.js`, `simulate.js`, `build-site.js`, `cards.js`, `generate-history.js` (then archived), `schedule.js` (archived), `data/league.json` (appearance records; reset), `data/history.json` (reset), `data/schedule.json` (reset), `data/config.json` (`narrative`, `imagegen`, `aiPhotos`), `LFA.bat`, `package.json`, `.gitignore`, `CLAUDE.md`.
