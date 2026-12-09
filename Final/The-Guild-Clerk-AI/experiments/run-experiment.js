
// CART 498 - Controlled Experiment Runner
// Comparing memory and inter-agent feedback

require("dotenv").config();

const fs = require("node:fs/promises");
const path = require("node:path");

const {
    generateSituation
} = require("../server/agents/narrator");

const {
    generateNPC
} = require("../server/agents/npc");

const {
    createWorldState,
    getNarratorContext,
    getNPCContext
} = require("../server/engine/worldState");


// Number of trials per experimental condition

const TRIALS = Number(process.argv[2] || 1);


// Load fixed starting scenario

async function loadBaseline() {

    const file = await fs.readFile(
        path.join(__dirname, "session-01.json"),
        "utf8"
    );

    // Remove PowerShell UTF-8 BOM if present

    const session = JSON.parse(
        file.replace(/^\uFEFF/, "")
    );

    const firstEvent = session.finalReport?.[0];

    if (!firstEvent?.analysis) {
        throw new Error("Invalid baseline session.");
    }

    return firstEvent;
}


// Run one experimental condition

async function runExperiment(mode, trial, firstEvent) {

    const state = createWorldState(mode);

    // Preserve the original experimental configuration
state.maxRounds = 3;

    // Every experiment begins from the same event

    state.round = 2;

    state.history = [
        structuredClone(firstEvent)
    ];

    const narratorContext = getNarratorContext(state);
    const npcContext = getNPCContext(state);

    console.log(
        `Running Mode ${mode}, Trial ${trial}...`
    );

    const startedAt = Date.now();


    // AI 1 - Narrator

    const narrator = await generateSituation(
        narratorContext
    );


    // AI 2 - NPC Manager

    const npc = await generateNPC(
        narrator.content,
        npcContext,
        { reasoningEffort: "default" } // Preserve original research configuration.
    );


    // Calculate reported API costs

    const costs = [
        narrator.usage?.cost,
        npc.usage?.cost
    ];

    const totalCost = costs.every(Number.isFinite)
        ? costs.reduce((sum, cost) => sum + cost, 0)
        : null;


    // Collect research data

    return {
        mode,
        trial,

        condition: state.experiment,

        timestamp: new Date().toISOString(),

        baseline: {
            situation: firstEvent.situation,
            npc: firstEvent.npc,
            playerChoice: firstEvent.playerChoice,
            overseerAnalysis: firstEvent.analysis
        },

        input: {
            narratorContext,
            npcContext,
            npcNarrativeInput: narrator.content
        },

        output: {
            narrator,
            npc
        },

        metrics: {
            durationMs: Date.now() - startedAt,
            narratorDurationMs: narrator.performance?.durationMs ?? null,
            npcDurationMs: npc.performance?.durationMs ?? null,
            totalCostUSD: totalCost
        }
    };
}


// Main experiment

async function main() {

    if (
        !Number.isInteger(TRIALS) ||
        TRIALS < 1 ||
        TRIALS > 10
    ) {
        throw new Error(
            "Trials must be an integer from 1 to 10."
        );
    }

    const firstEvent = await loadBaseline();

    const runId = new Date()
        .toISOString()
        .replace(/[:.]/g, "-");

    const outputFolder = path.join(
        __dirname,
        "controlled-results",
        runId
    );

    await fs.mkdir(outputFolder, {
        recursive: true
    });

    for (let trial = 1; trial <= TRIALS; trial++) {

        // Rotate the order between trials

        const orders = [
            ["A", "B", "C"],
            ["B", "C", "A"],
            ["C", "A", "B"]
        ];

        const modes = orders[(trial - 1) % 3];

        for (const mode of modes) {

            const filename = `mode-${mode}-trial-${trial}.json`;

            try {

                const result = await runExperiment(
                    mode,
                    trial,
                    firstEvent
                );

                await fs.writeFile(
                    path.join(outputFolder, filename),
                    JSON.stringify(result, null, 2)
                );

                console.log(
                    `Mode ${mode}, Trial ${trial}: COMPLETED`
                );

                console.log(
                    "Cost (USD):",
                    result.metrics.totalCostUSD
                );

            } catch (error) {

                await fs.writeFile(
                    path.join(outputFolder, filename),
                    JSON.stringify({
                        mode,
                        trial,
                        status: "failed",
                        error: error.message
                    }, null, 2)
                );

                console.error(
                    `Mode ${mode}: FAILED`,
                    error.message
                );
            }
        }
    }

    console.log("\nEXPERIMENT FINISHED");
    console.log("Results:", outputFolder);
}

main().catch(error => {

    console.error(error.message);

    process.exitCode = 1;
});
