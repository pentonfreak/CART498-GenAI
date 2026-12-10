# The Guild Clerk — AI Edition

CART 498 · Generative AI final project · Nguyen Huynh Bao Khuong

An interactive fantasy narrative about surveillance, behavioral prediction and institutional power. As Clerk 071, the player makes seven administrative and moral decisions in an Adventurer's Guild. The system generates the story, characters, illustrations and a final fictional surveillance report. Inspired by Shoshana Zuboff's surveillance capitalism and the Panopticon.

## Run locally

Use Node.js 22 or newer. From this project directory:

```sh
npm ci
npm start
```

Create a local `.env` using `.env.example` before starting the server. Fill in your own OpenRouter and Replicate credentials; never commit them. Open http://localhost:3000 in the browser, not Live Server. After pulling source changes, stop and restart Node and hard refresh the browser. Check http://localhost:3000/api/health; the archive-enabled server reports version 1.0.7 and researchArchive: true.

On Windows PowerShell use `npm.cmd ci`, `npm.cmd start` and `npm.cmd test` if execution policy blocks npm.ps1.

## Private Render demo

On Render, the entire site and all AI routes require HTTP Basic Authentication.
Set `DEMO_USERNAME` and `DEMO_PASSWORD` in Render Environment using a unique strong password, then deploy. Do not put the credentials in Git or a public PDF. Share them privately with the intended reviewer. Only GET/HEAD `/api/health` is public. If either credential is absent, the demo returns 503 rather than exposing paid endpoints. Local use is unchanged unless demo credentials or `DEMO_AUTH_REQUIRED=true` are set. Use HTTPS for remote access. This is a shared-password demo gate, not individual accounts or comprehensive abuse/rate-limit protection.

## How to play

1. Choose an experience mode and begin a new journey.
2. Read each chapter, interact with its NPC and choose one of three options.
3. Complete all seven decisions. The ending page shows the final narrative and offers an illustrated chronicle and confidential behavioral report.
4. Download Research Data. Keep the original session-specific filename and verify the ID against the ending URL and terminal.

The behavioral scores are fictional LLM interpretations of in-game choices, not psychological assessments of the player.

## Generative architecture

| Component | Model / role |
|---|---|
| Narrator | GPT-4o mini — situation and conflict |
| NPC Manager | Gemini 3.5 Flash — character, dialogue, three choices |
| Panopticon Overseer | Mistral Small 2603 — analysis, fictional scores, consequence and feedback |
| Ending | Mistral Small 2603 — conclusion based on seven decisions |
| Illustrator | GPT-4o mini translates text to a visual prompt; Stable Diffusion XL generates images via Replicate |

The project combines text generation and latent diffusion image generation using pretrained models. It does not train or fine-tune a model.

In Mode C, Overseer analysis informs the next Narrator context before NPC generation. In A/B, the next chapter can generate concurrently with Overseer analysis, since it does not depend on its feedback. Every ending waits for the final analysis. The frontend receives a provisional narrative over NDJSON and starts illustration while the NPC is being generated; choices become available only after a committed chapter. Image generation is asynchronous and queued to respect provider rate limits.

## Research design

**Research question:** How do structured narrative memory and inter-agent feedback affect narrative continuity, character consistency, and creative variation in an interactive fictional environment?

| Mode | Narrator / NPC historical memory | Explicit Overseer feedback to Narrator |
|---|---|---|
| A — Baseline | No | No |
| B — Memory Only | Yes | No |
| C — Full System | Yes | Yes |

The Overseer and Ending retain full decision history in all modes; NPC feedback in C is indirect via the Narrator. The controlled experiment runner uses the same fixed first event, then generates Round 2 with three trials per mode in the main run. It explicitly requests default NPC reasoning effort to preserve the original experimental configuration. See [research and performance notes](docs/RESEARCH.md) for results and limitations.

## Research records

- `experiments/controlled-results/`: original pilot and main controlled trials.
- `experiments/reasoning-results/`: separate NPC reasoning benchmark.
- `experiments/final-gameplay/`: supplementary completed sessions. Count unique session IDs; the old test-gameplay-1/2/3 files are byte-identical copies of the baseline C session.
- `experiments/auto-saved/`: local server-generated gameplay backups for newly completed sessions (ignored by Git and not publicly served). The server backup excludes browser-only image metadata.
- Browser exports contain available illustration metadata, but do not embed PNG files. Generated images are saved locally under `public/generated/` and ignored by Git.

Keep the downloaded JSON even if the automatic archive succeeds. A fresh tab cannot access another tab's sessionStorage. Do not type the literal placeholder SESSION-ID into the ending URL. Legacy recovery is explicit and only available when a valid old snapshot remains in that tab. Back up important server files separately; local files on ephemeral hosting may disappear on restart or redeploy.

## Offline regression tests

```sh
npm test
```

Runs nine explicitly selected suites: demo access protection, session isolation, HTTP integration, NDJSON parsing, performance logging, pipeline transactions, request replay, mode integrity and Replicate queue. The integration suite starts its own ephemeral localhost server and writes only to a temporary directory. AI providers are mocked; no credentials or API credits are required. The older standalone test-replicate.js is excluded because it calls a live provider.

The first seven suites passed on Windows before the integration test was added. The new integration suite and updated recovery tests passed in a simulated harness; native HTTP/filesystem verification of the latest branch is still required before merge.

## Limitations

LLM memory is not a guarantee of factual narrative consistency. An ending can misstate earlier fictional scores despite receiving correct history. Async portraits may finish after a chapter has changed, leaving fewer portrait records in an export than chapters. Latency varies with provider load and history length. The app is a course prototype with in-memory active sessions and local archival storage, not a production multi-user service; the Render demo has shared-password access protection. Do not store real personal or sensitive information in the game.
