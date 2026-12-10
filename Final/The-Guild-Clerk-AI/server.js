
// THE GUILD CLERK - AI EDITION
// CART 498 - Generative AI Final Project

// 1. Dependencies
const express = require("express");
const dotenv = require("dotenv");
const path = require("path");

// 2. Environment configuration
dotenv.config();

// 3. Import AI agents
const {
    generateSituation
} = require("./server/agents/narrator");

const {
    generateNPC
} = require("./server/agents/npc");

const {
    analyzeDecision
} = require("./server/agents/overseer");

const {
    startGame,
    processChoice
} = require("./server/engine/gameEngine");

const {
    illustrateScene
} = require("./server/agents/illustrator");

const { createGameRequestRegistry } = require("./server/engine/gameRequests");
const gameRequests = createGameRequestRegistry();
const { saveCompletedResearch } = require("./server/engine/researchArchive");
const researchDirectory = path.join(__dirname, "experiments", "auto-saved");

// Never rerun a committed decision because the backup disk failed.
async function archiveIfCompleted(game) {
    if (game.status !== "completed") return game;
    try {
        const filename = await saveCompletedResearch(game, researchDirectory);
        console.log("[RESEARCH] Saved " + filename);
        return { ...game, researchArchive: { status: "saved", filename } };
    } catch (error) {
        console.error("[RESEARCH ERROR]", error.message);
        return { ...game, researchArchive: { status: "failed" } };
    }
}

// 4. Initialize server
const app = express();
const PORT = process.env.PORT || 3000;
const VERSION = "1.0.7";

// 5. Middleware
app.disable("x-powered-by");

const { createDemoAuth } = require("./server/middleware/demoAuth");
app.use(createDemoAuth());

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

app.use(express.static(
    path.join(__dirname, "public")
));

// 6. Health check
// 6. Health check
app.get("/api/health", (req, res) => {
    res.json({
        status: "online",
        project: "The Guild Clerk - AI Edition",
        version: VERSION,
        researchArchive: true,

        agents: [
            "Narrator",
            "NPC Manager",
            "Overseer",
            "Illustrator"
        ],

        timestamp: new Date().toISOString()
    });
});

// ==========================================
// AI 1 - NARRATIVE GENERATOR
// ==========================================

app.post("/api/narrator", async (req, res, next) => {
    try {
        const worldState = {
            chapter: 1,

            player: {
                name: "Clerk 071",
                role: "Junior Clerk",
                gold: 150
            },

            location: "Adventurer's Guild",

            previousEvents: [],

            currentObjective:
                "Begin your first day working for the Guild."
        };

        const result = await generateSituation(worldState);

        res.json({
            success: true,
            agent: "Narrator",
            ...result
        });

    } catch (error) {
        next(error);
    }
});

// AI 2 - NPC Generator
// Coming next
// AI 2 - NPC Manager

app.post("/api/npc", async (req, res, next) => {
    try {
        const { situation } = req.body || {};

        if (
            typeof situation !== "string" ||
            !situation.trim() ||
            situation.length > 10000
        ) {
            return res.status(400).json({
                error: "A valid narrative situation is required."
            });
        }

        const result = await generateNPC(situation);

        res.json({
            success: true,
            agent: "NPC Manager",
            ...result
        });

    } catch (error) {
        next(error);
    }
});

// AI 3 - Panopticon Overseer
// Coming next


// AI 3 - Panopticon Overseer

app.post("/api/overseer", async (req, res, next) => {
    try {
        const {
            situation,
            npcData,
            choiceId
        } = req.body || {};

        if (
            typeof situation !== "string" ||
            !situation.trim() ||
            situation.length > 10000 ||
            !Array.isArray(npcData?.choices) ||
            !["A", "B", "C"].includes(choiceId)
        ) {
            return res.status(400).json({
                error: "Invalid situation, NPC data or choice."
            });
        }

        const playerChoice = npcData.choices.find(
            (choice) => choice?.id === choiceId
        );

        if (
            !playerChoice ||
            typeof playerChoice.text !== "string" ||
            !playerChoice.text.trim()
        ) {
            return res.status(400).json({
                error: "Player choice not found."
            });
        }

        const result = await analyzeDecision(
            situation,
            npcData,
            playerChoice
        );

        res.json({
            success: true,
            agent: "Overseer",
            playerChoice,
            ...result
        });

    } catch (error) {
        next(error);
    }
});


// AI 4 - Image Generator
// Coming next




// GAME ENGINE API

// Opt-in NDJSON transport; ordinary JSON callers remain unchanged.
async function sendGame(req, res, next, fingerprint, run) {
    if (!String(req.headers.accept || "").includes("application/x-ndjson")) {
        return res.json({ success: true, ...await run(() => {}) });
    }

    const id = req.body?.requestId;
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(id)) {
        return res.status(400).json({ error: "Invalid game request ID." });
    }

    res.set({
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no"
    });
    res.flushHeaders();

    const emit = (type, data) => {
        if (!res.destroyed && !res.writableEnded) {
            res.write(JSON.stringify({ type, data }) + "\n");
        }
    };
    let subscription;
    const detach = () => subscription?.unsubscribe();
    res.on("close", detach);

    try {
        subscription = gameRequests.execute(
            id, fingerprint, run, data => emit("narrative", data)
        );
        const game = await subscription.promise;
        emit("complete", { success: true, ...game });
    } catch (error) {
        console.error("[SERVER ERROR]", error.message);
        emit("error", {
            status: error.status || 500,
            error: error.status && error.status < 500
                ? error.message
                : "The Guild could not complete this chapter. Please try again."
        });
    } finally {
        detach();
        if (!res.destroyed && !res.writableEnded) res.end();
    }
}

// Start a new game session


app.post("/api/game/start", async (req, res, next) => {
    try {

        const { mode = "C" } = req.body || {};

        if (!["A", "B", "C"].includes(mode)) {
            return res.status(400).json({
                error: "Experiment mode must be A, B or C."
            });
        }

        await sendGame(req, res, next, JSON.stringify(["start", mode]),
            onNarrative => startGame(mode, onNarrative));

    } catch (error) {

        next(error);

    }
});


// Process a player decision

app.post("/api/game/choose", async (req, res, next) => {

    try {

        const {
            sessionId,
            choiceId,
            round
        } = req.body || {};

        await sendGame(req, res, next,
            JSON.stringify(["choose", sessionId, choiceId, round]),
            async onNarrative => archiveIfCompleted(
                await processChoice(sessionId, choiceId, round, onNarrative)));

    } catch (error) {

        next(error);
    }
});

// ==========================================
// ERROR HANDLING
// ==========================================


// AI 4 - The Illustrator

app.post("/api/illustrator", async (req, res, next) => {

    try {

        const { narrative } = req.body || {};

        if (
            typeof narrative !== "string" ||
            !narrative.trim() ||
            narrative.length > 20000
        ) {
            return res.status(400).json({
                error: "A valid narrative is required."
            });
        }

        console.log("[ILLUSTRATOR] Generating artwork...");

        const result = await illustrateScene(narrative);

        console.log("[ILLUSTRATOR] Artwork completed.");

        res.json({
            success: true,
            agent: "Illustrator",
            ...result
        });

    } catch (error) {

        next(error);

    }
});


app.use("/api", (req, res) => {
    res.status(404).json({
        error: "API endpoint not found",
        path: req.originalUrl
    });
});

app.use((err, req, res, next) => {
    console.error("[SERVER ERROR]", err.message);

    res.status(err.status || 500).json({
        error: "The Guild server could not process the request."
    });
});

// ==========================================
// START SERVER
// ==========================================

module.exports = app;

if (require.main === module) {
const server = app.listen(PORT, () => {
    console.log("====================================");
    console.log(" THE GUILD CLERK - AI EDITION");
    console.log("====================================");
    console.log(" Server status: ONLINE");
    console.log(` Server: http://localhost:${PORT}`);
    console.log(` Health: http://localhost:${PORT}/api/health`);
    console.log(" Narrator endpoint: REGISTERED");
    console.log(` Version: ${VERSION}`);
    console.log("====================================");
});

server.on("error", (error) => {
    console.error("Server startup failed:", error.message);
    process.exit(1);
});
}
