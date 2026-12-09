# The Guild Clerk — AI Edition

**An Experimental Multi-Agent Generative AI Web Application**

Huynh Bao Khuong Nguyen  
CART 498 — Generative AI · Concordia University  
Instructor: Gabriel Vigliensoni · Fall 2026

## 1. Project overview

The Guild Clerk is an interactive medieval fantasy web application in which the player takes the role of a newly hired clerk at an Adventurers' Guild. The player receives assignments, encounters non-player characters (NPCs), and makes decisions concerning institutional authority, privacy, loyalty, and personal freedom. Behind the narrative, an AI Overseer records and interprets these fictional decisions, constructing a behavioral profile and, in the full experience, suggesting how the next situation should develop.

The project builds on the visual design and surveillance theme of my [CART 211 project, The Guild Registry](https://github.com/pentonfreak/CART211/tree/main/FINAL%20-%20Main/Main). Unlike that earlier implementation, the AI Edition generates situations, dialogue, choices, endings, and an optional final illustration through a server-side generative AI pipeline. The underlying application logic and experimental conditions are explicitly defined in JavaScript rather than delegated entirely to the models.

The artistic concept draws on Shoshana Zuboff's discussion of surveillance capitalism and the Panopticon as discussed by Michel Foucault. The Guild acts as a fictional institution that transforms ordinary decisions into records and uses those records to influence the environment in which later decisions are made. The project is an artistic simulation of these ideas, not a system for measuring actual human psychology.

## 2. Research question

**How do structured narrative memory and inter-agent feedback affect narrative continuity, character consistency, and creative variation in an interactive fictional environment?**

The main objective is to investigate how the information exchanged between generative AI models changes their outputs. A secondary investigation examines which narrative details are preserved or lost when a generated story is translated into an image prompt and then into an illustration.

The project uses pretrained models through APIs. It does not train or fine-tune models. The term *agent* refers to a model call with a designated role, instructions, and inputs within a human-designed workflow; it does not imply autonomous or independent intelligence.

## 3. Generative systems

| Role | Model used in the recorded experiments | Input | Output |
| --- | --- | --- | --- |
| Narrator | `openai/gpt-4o-mini` | Filtered world state and role instructions | Text: title, location, situation, conflict |
| NPC Manager | `google/gemini-3.5-flash` | Current narrative and filtered narrative history | JSON: NPC, dialogue, three choices |
| Overseer | `mistralai/mistral-small-2603` | Situation, NPC, selected choice, complete prior context | JSON: observation, profile, prediction, assessment, consequence, next-event direction; text for the ending |
| Illustrator | GPT-4o mini + Stable Diffusion XL | Completed narrative and art-direction prompt | Intermediate text prompt, generated image, image metadata |

The three language-model roles use OpenRouter. The Illustrator uses the Narrator model to translate the ending into a visual description, then sends that description to SDXL through Replicate. The two media types are text and image; the two broad model architecture families are transformer-based language models and latent diffusion. GPT-4o mini is reused for visual prompt generation, so there are four distinct model identities in the recorded setup, not five.

The SDXL experiment uses `stability-ai/sdxl:7762fd07cf82c948538e41f63f77d685e02b063e37e496e96eefd46c929f9bdc`, with one 1024 × 768 image, 25 inference steps and guidance scale 7.5. The role instructions are in [`server/prompts/`](server/prompts/). Model IDs are configurable using environment variables; changing them may change the research conditions and results.

## 4. Technical architecture

```mermaid
flowchart TD
    UI[Browser: HTML CSS JS] -->|Start game or submit choice| API[Express API]
    API --> Engine[Game engine and world state]
    Engine --> Filter[Experimental context filter]
    Filter --> N[Narrator: GPT]
    N --> NPC[NPC Manager: Gemini]
    Filter --> NPC
    NPC -->|Situation dialogue and choices| UI
    UI -->|Selected choice| API
    Engine --> O[Overseer: Mistral]
    O --> H[Complete session history]
    H --> Filter
    H --> E[Ending generation: Mistral]
    E --> UI
    UI -->|Optional illustration request| I[Illustrator: GPT prompt]
    I --> SD[Replicate: SDXL]
    SD --> P[Local generated image]
    P --> UI
    UI --> X[JSON research export]
```

The arrows represent the overall application workflow, not simultaneous model execution. The JavaScript game engine controls when each operation runs. Only Mode C returns Overseer analysis to the Narrator as feedback for the next round.

### Software stack

- Frontend: HTML5, CSS, JavaScript, DOM manipulation, Fetch API, browser `sessionStorage`.
- Backend: Node.js, Express, dotenv; CommonJS modules and built-in Node.js `fetch`.
- Cloud inference: [OpenRouter](https://openrouter.ai/) for language models and [Replicate](https://replicate.com/) for SDXL.
- Development and version control: Visual Studio Code, PowerShell, Git and GitHub.
- Data: JSON session history, controlled experiment logs and locally downloaded images. No external training dataset, vector database or retrieval system is used.

### Project structure

```text
The-Guild-Clerk-AI/
├── public/
│   ├── assets/              # Original CART 211 visual assets
│   ├── css/style.css         # Interface styling
│   ├── js/
│   │   ├── game.js           # Gameplay API calls and DOM rendering
│   │   └── ending.js         # Final report, illustration and export
│   ├── index.html           # Introduction and mode selection
│   ├── game.html            # Dynamic interactive narrative
│   ├── ending.html          # Final narrative and surveillance reveal
│   └── generated/           # Created at runtime; ignored by Git
├── server/
│   ├── agents/              # Narrator, NPC, Overseer, Illustrator
│   ├── engine/
│   │   ├── gameEngine.js     # Sessions, rounds, decisions and ending
│   │   └── worldState.js     # Memory and experimental context filters
│   ├── prompts/             # Role instructions and art direction
│   └── services/            # OpenRouter and Replicate API wrappers
├── experiments/
│   ├── session-01.json       # Initial complete gameplay session
│   ├── image-01.json         # Initial narrative-to-image experiment
│   ├── 7dec8f8c-26d6-418d-9224-da1970a57f44.png
│   ├── run-experiment.js    # Controlled one-transition experiment
│   └── controlled-results/  # Pilot and main trial results
├── tests/
│   ├── test-modes.js        # Local context-filter assertions
│   └── test-replicate.js    # Replicate authentication check
├── server.js               # Express routes and static file serving
├── package.json
├── package-lock.json
├── .gitignore
└── README.md
```

### Game state and data flow

A session has a random UUID, experimental mode, player data, round number, maximum of three rounds, status, current narrative/NPC output, history, and ending. Active sessions are stored in a server-side `Map`. The browser submits a session ID, round number, and choice ID; the server checks these against the current session rather than accepting arbitrary choice text from the client. A busy flag prevents overlapping decisions in one session.

After each decision, the Overseer produces a structured JSON interpretation. The engine records the event and prepares the next context according to the selected mode. The Narrator generates a new situation, and the NPC Manager receives it together with its permitted history. After the third choice, the Overseer generates an ending using the complete recorded history in all modes. The game commits the next round only after generation succeeds.

The completed session is passed to the ending page through browser `sessionStorage`. The player can reveal the report and optionally request an illustration. The interface reads the displayed behavioral scores from the recorded JSON rather than asking a model to regenerate them.

### API reference

All requests with bodies use `Content-Type: application/json`.

| Method | Endpoint | Request body / purpose |
| --- | --- | --- |
| GET | `/api/health` | Server status and registered agents |
| POST | `/api/game/start` | `{ "mode": "C" }` (A, B or C; default C) |
| POST | `/api/game/choose` | `{ "sessionId": "...", "choiceId": "A", "round": 1 }` |
| POST | `/api/illustrator` | `{ "narrative": "..." }` |
| POST | `/api/narrator` | Standalone Narrator test using a server-defined initial state |
| POST | `/api/npc` | `{ "situation": "..." }` |
| POST | `/api/overseer` | `{ "situation": "...", "npcData": { "choices": [...] }, "choiceId": "B" }` |

The game endpoints return a success flag and public game state. During gameplay, this includes the current situation, NPC, dialogue and choices. On completion, it includes the ending and `finalReport` history. The Illustrator returns the source narrative, visual prompt, model IDs, prediction ID, image URL and available usage/metrics. Errors use HTTP status codes and an error message; detailed server errors are printed in the Node.js terminal.

## 5. Installation and usage

### Requirements

- A recent Node.js version with built-in `fetch` (developed on Node.js v26.14.0).
- npm, Git and a modern web browser.
- Internet access and OpenRouter API credentials with available credits.
- Replicate API credentials with available billing or credits for illustration generation.
- No dedicated local GPU is required for the current cloud-inference implementation.

### Installation (Windows PowerShell)

```powershell
git clone https://github.com/pentonfreak/CART498-GenAI.git
cd CART498-GenAI/Final/The-Guild-Clerk-AI
npm.cmd ci
```

Create a `.env` file in this project directory (not in `public/`) containing the following configuration. Replace the placeholders with your own keys.

```dotenv
PORT=3000
OPENROUTER_API_KEY=YOUR_OPENROUTER_KEY
NARRATOR_MODEL=openai/gpt-4o-mini
NPC_MODEL=google/gemini-3.5-flash
OVERSEER_MODEL=mistralai/mistral-small-2603
REPLICATE_API_TOKEN=YOUR_REPLICATE_TOKEN
ILLUSTRATOR_MODEL=stability-ai/sdxl:7762fd07cf82c948538e41f63f77d685e02b063e37e496e96eefd46c929f9bdc
```

Never commit real API keys. The `.gitignore` excludes `.env`, dependency folders, logs and runtime-generated images. Model availability, pricing and provider access can change.

Start the application:

```powershell
npm.cmd start
```

On other operating systems, use `npm ci` and `npm start`. The application can also be started with `node server.js`.

Open [http://localhost:3000](http://localhost:3000). Check [http://localhost:3000/api/health](http://localhost:3000/api/health) if the server does not appear to be running.

**Do not use the VS Code Go Live extension for this project.** It serves static files but does not execute the Express backend. Opening the frontend on a different port can cause `/api/game/start` to return a non-JSON or empty response.

### Playing the game

1. Select an experience mode on the home page (Mode C is the full experience).
2. Receive the badge and begin the first assignment.
3. Read the generated situation and NPC dialogue, then select one of the three choices.
4. Repeat for three rounds. The system generates a final narrative and displays the final report page.
5. Select **Generate Chronicle** to request an optional SDXL illustration. This incurs separate API usage.
6. Select **Access Confidential Records** to reveal the fictional behavioral profile and decision history.
7. Select **Download Research Data** to export the session and any illustration metadata as JSON. Save the image separately if needed; the JSON does not embed its pixels.

Refreshing the gameplay page starts a new session and may incur API costs. Restarting the server clears active sessions. The completed report and artwork metadata are stored in the browser for the current tab session; the actual generated image is saved on the server filesystem.

## 6. Experimental methodology

The study compares three context conditions while keeping the model roles and role instructions unchanged.

| Condition | Prior narrative history supplied to Narrator/NPC | Overseer feedback supplied directly to Narrator |
| --- | --- | --- |
| A — Baseline | No | No |
| B — Memory only | Yes | No |
| C — Memory and feedback | Yes | Yes |

All modes retain complete session history on the server and allow Overseer analysis. All use the same complete-history ending procedure. In Mode C, the NPC Manager receives feedback indirectly through the generated situation, not directly through its memory context. This is a context ablation study, not a comparison of trained versus untrained models.

### Controlled experiment

[`experiments/run-experiment.js`](experiments/run-experiment.js) uses the first event of [`experiments/session-01.json`](experiments/session-01.json) as the fixed starting point. In this event, Clerk 071 confronts Master Vaelen Thorne about confidential surveillance records. The same prior event, player decision and stored Overseer analysis are used as the reference for all conditions. Mode A's context filter intentionally withholds that history from the narrative models.

The runner generates Round 2 only, using the Narrator and NPC Manager. It does not re-run the Overseer, request an illustration, or simulate another player decision. This isolates a single narrative transition from one established starting point. Generation order rotates across trials (A/B/C, B/C/A, C/A/B).

Run the context-filter test without API charges:

```powershell
node tests/test-modes.js
```

Optional Replicate authentication check (does not generate an image):

```powershell
node tests/test-replicate.js
```

To reproduce the controlled experiment with one trial per condition:

```powershell
node experiments/run-experiment.js 1
```

For three trials per condition:

```powershell
node experiments/run-experiment.js 3
```

The runner accepts 1–10 trials per condition, makes two language-model requests per successful trial, and saves results under a new timestamped directory in `experiments/controlled-results/`. API usage is billable. The existing `npm test` script is a placeholder; use the direct test command above.

### Recorded data

Each controlled result contains the mode, trial, timestamp, fixed baseline, actual filtered inputs, generated situation, NPC JSON, returned model identifiers, available token usage, reported API cost and elapsed time. Failed trials are recorded separately as error entries by the runner. The complete gameplay export additionally includes selected choices, Overseer interpretations and ending information. This logging captures the input context and parsed outputs, but not every raw provider response or exact request payload.

## 7. Preliminary findings

The recorded dataset consists of a [three-sample pilot](experiments/controlled-results/2026-12-08T17-17-55-584Z/) and a [nine-sample main experiment](experiments/controlled-results/2026-12-08T17-18-42-229Z/). All twelve saved trials produced valid outputs. The following analysis uses only the nine main samples, three per condition.

| Criterion | Mode A | Mode B | Mode C |
| --- | ---: | ---: | ---: |
| Explicit continuation of the previous confrontation | 0/3 | 3/3 | 3/3 |
| Vaelen retained as the principal NPC with his established role | 0/3 | 1/3 | 3/3 |
| Promotion/retraction scenario matches the stored Overseer directive | 0/3 | 0/3 | 3/3 |
| Mean generation time (seconds) | 10.76 | 12.22 | 11.41 |
| Mean reported API cost (USD) | 0.01398 | 0.01433 | 0.01374 |

The first three criteria are manually coded observations, not automated or independently validated scores. The last two are calculated from the recorded metrics. The nine main trials cost approximately USD 0.126; the combined pilot and main trials cost approximately USD 0.164, excluding initial gameplay and image generation.

Mode A frequently introduced unrelated situations or repeated the discovery of confidential records. One output reused Vaelen's name but changed his role. Mode B continued the prior confrontation while producing varied developments, including a public inquiry, manipulated quest assignments and a possible alliance with Vaelen. Mode C consistently generated a promotion offer in exchange for retracting the accusations, matching the stored Overseer direction.

These observations suggest that narrative memory supports continuity and that feedback can make the next scene more predictable. However, retaining the same NPC is not inherently a sign of better storytelling, and following a supplied directive does not prove superior creativity or coherence. Mode C's repeated scenario also suggests a possible trade-off between narrative control and variation.

### Additional observations

- In the initial full gameplay session, the ending claimed that both independence and privacy awareness peaked at 98. The recorded maxima were 95 and 98 respectively. This illustrates a factual inconsistency even when the model receives the relevant history.
- The ending also described actions beyond the explicit player choices. Some were foreshadowed by the Overseer's proposed direction, but they demonstrate the need to distinguish generated consequences from actions actually chosen by the player.
- In the [image experiment](experiments/image-01.json), GPT's prompt preserved the medieval courtyard, ledger, audience and dramatic lighting. The resulting SDXL illustration strongly conveys atmosphere and architecture, but the act of publicly reading the ledger is less clear. One image is illustrative evidence, not a general assessment of the image model.

## 8. Limitations, ethics and future improvements

This is an exploratory creative research prototype. The controlled study has a small sample size, a single starting scenario, one stored Overseer directive and a single transition. It does not establish statistical significance, long-term coherence, superiority over a single-model system, or actual prediction or manipulation of human behavior. The behavioral scores are model-generated fictional interpretations, not validated psychological measurements.

The application processes fictional in-game decisions and generated content through external API providers. It does not request a player's real name, age, location or other personal profile as part of gameplay; ordinary service and network metadata may still be handled by the providers. The application discloses its use of AI and fictional behavioral profiles. The design does not claim anonymous or private processing by third-party services.

Current engineering limitations include in-memory sessions, no persistent database, incomplete recovery after refresh/restart, potential variability and invalid JSON from models, provider-dependent availability, API latency and cost, and no authentication or rate limiting. It should be used as a local or controlled demonstration rather than exposed as an unrestricted public service. Some version labels in the current server code differ; this does not change the experimental conditions.

The next visual improvement is to shorten the displayed story passages and place illustrations between narrative sections, drawing inspiration from visual novels while retaining the original Guild aesthetic. This is planned presentation-layer work, not a feature of the documented version. To preserve the experimental comparison, any changes to the actual model prompts or inputs should be documented and evaluated as a new configuration.

## 9. Troubleshooting

| Symptom | Suggested check |
| --- | --- |
| `Cannot GET /` | Ensure `public/index.html` exists and run `node server.js` from the project directory. |
| `Unexpected end of JSON input` after receiving the badge | Use the Express URL on port 3000, not VS Code Go Live. Check the Node.js terminal and browser Network panel if it persists. |
| API returns a generic server error | Inspect the server terminal, check `.env`, model access, available credits and network connectivity. Never share API keys. |
| Session not found / outdated round | The server may have restarted, or a previous request may have advanced the session. Return to the main menu if needed. |
| Illustration fails | Verify Replicate authentication, billing and model access. Text gameplay remains separate from the optional illustration request. |

## 10. Acknowledgments and development transparency

The original Guild concept, interface design and artistic direction developed from my CART 211 work. I used ChatGPT as a coding, debugging and research-planning assistant during development, including help with the AI integration, game engine, experimental runner and documentation. The model roles, prompts, experiment conditions, generated outputs and their limitations are included here to make the process inspectable. The research interpretations should be reviewed against the actual recorded outputs.

### Conceptual references

Foucault, Michel. 1977. *Discipline and Punish: The Birth of the Prison*. Translated by Alan Sheridan. Pantheon Books.

Zuboff, Shoshana. 2019. *The Age of Surveillance Capitalism: The Fight for a Human Future at the New Frontier of Power*. PublicAffairs.

Technical resources: [Node.js](https://nodejs.org/), [Express](https://expressjs.com/), [OpenRouter documentation](https://openrouter.ai/docs), and [Replicate documentation](https://replicate.com/docs). The source code and experimental logs in this repository are the primary technical evidence for the implementation and results described above.
