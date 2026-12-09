
// The Guild Clerk - Game Engine
// Version 1.0.6 - Experimental Control System

const { performance } = require("node:perf_hooks");

const {
    generateSituation
} = require("../agents/narrator");

const {
    generateNPC
} = require("../agents/npc");

const {
    analyzeDecision,
    generateEnding
} = require("../agents/overseer");

const {
    createWorldState,
    getStoryContext,
    getNarratorContext,
    getNPCContext
} = require("./worldState");


// ========================================
// 1. SESSION MANAGEMENT
// ========================================

const sessions = new Map();

function gameError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}


// ========================================
// 2. ROUND GENERATION
// ========================================

async function generateRound(state, onNarrative = () => {}) {
    const startedAt = performance.now();

    console.log(
        `[EXPERIMENT ${state.experimentMode}] ` +
        `Generating Round ${state.round}`
    );

    // Prepare context according to experiment mode

    const narratorContext = getNarratorContext(state);
    const npcContext = getNPCContext(state);

    // AI 1 - Narrator

    const narrator = await generateSituation(
        narratorContext
    );

    // A provisional event: not a committed chapter or playable decision.
    onNarrative({
        sessionId: state.sessionId,
        experimentMode: state.experimentMode,
        experiment: state.experiment,
        round: state.round,
        maxRounds: state.maxRounds,
        player: state.player,
        status: "playing",
        situation: narrator.content
    });

    // AI 2 - NPC Manager

    const npc = await generateNPC(
        narrator.content,
        npcContext
    );

    const roundGenerationMs = Math.round(performance.now() - startedAt);
    console.log("[PERFORMANCE] Round generation", JSON.stringify({
        mode: state.experimentMode,
        round: state.round,
        durationMs: roundGenerationMs
    }));

    return {
        narrator,
        npc,
        roundGenerationMs,

        context: {
            narrator: narratorContext,
            npc: npcContext
        }
    };
}


// ========================================
// 3. PUBLIC GAME STATE
// ========================================

function publicState(state) {

    const result = {
        sessionId: state.sessionId,

        experimentMode: state.experimentMode,
        experiment: state.experiment,

        round: state.round,
        maxRounds: state.maxRounds,
        status: state.status,

        player: state.player
    };

    if (state.status === "completed") {

        result.ending = state.ending.content;

        result.endingModel = state.ending.model;
        result.endingUsage = state.ending.usage;
        result.endingPerformance = state.ending.performance;

        result.finalReport = state.history;

    } else {

        result.situation =
            state.current.narrator.content;

        result.npc =
            state.current.npc.content.npc;

        result.dialogue =
            state.current.npc.content.dialogue;

        result.choices =
            state.current.npc.content.choices;
    }

    return result;
}


// ========================================
// 4. START GAME
// ========================================

async function startGame(mode = "C", onNarrative = () => {}) {

    const state = createWorldState(mode);

    console.log(
        `[GAME] Starting session ${state.sessionId}`
    );

    console.log(
        `[EXPERIMENT] Mode ${mode}: ` +
        state.experiment.name
    );

    state.current = await generateRound(state, onNarrative);

    sessions.set(state.sessionId, state);

    return publicState(state);
}


// ========================================
// 5. PROCESS PLAYER DECISION
// ========================================

async function processChoice(
    sessionId,
    choiceId,
    round,
    onNarrative = () => {}
) {

    const state = sessions.get(sessionId);

    if (!state) {
        throw gameError(
            "Game session not found.",
            404
        );
    }

    if (state.status === "completed") {
        throw gameError(
            "The game has already ended."
        );
    }

    if (state.busy) {
        throw gameError(
            "A decision is being processed.",
            409
        );
    }

    if (round !== state.round) {
        throw gameError(
            "Invalid or outdated round.",
            409
        );
    }

    const playerChoice =
        state.current.npc.content.choices.find(
            choice => choice.id === choiceId
        );

    if (!playerChoice) {
        throw gameError("Invalid player choice.");
    }

    state.busy = true;
    const decisionStartedAt = performance.now();

    try {

        console.log(
            `[GAME] Round ${state.round} - ` +
            `Choice ${choiceId}`
        );

        // Prepare Overseer context

        const overseerContext =
            getStoryContext(state);

        // In A/B, the next chapter does not depend on Overseer feedback.
        // This provisional event contains exactly the narrative memory
        // consumed by getNarratorContext/getNPCContext in those modes.
        const memoryEvent = {
            round: state.round,
            situation: state.current.narrator.content,
            npc: state.current.npc.content,
            playerChoice
        };

        const analyze = () => analyzeDecision(
            memoryEvent.situation,
            memoryEvent.npc,
            playerChoice,
            overseerContext
        );

        const parallel =
            !state.experiment.feedback && state.round < state.maxRounds;
        let overseer;
        let nextRound;

        if (parallel) {
            const provisionalState = {
                ...state,
                round: state.round + 1,
                history: [...state.history, memoryEvent]
            };

            // Wait for BOTH branches, even if one fails. This keeps the
            // session locked until all in-flight work has settled.
            const [analysisResult, generationResult] = await Promise.allSettled([
                analyze(),
                generateRound(provisionalState, onNarrative)
            ]);

            if (analysisResult.status === "rejected") {
                throw analysisResult.reason;
            }
            if (generationResult.status === "rejected") {
                throw generationResult.reason;
            }

            overseer = analysisResult.value;
            nextRound = generationResult.value;
        } else {
            // Mode C needs the actual feedback. All endings need the
            // final decision's analysis, irrespective of experiment mode.
            overseer = await analyze();
        }


        // ====================================
        // 6. EXPERIMENT DATA LOGGING
        // ====================================

        const event = {

            round: state.round,

            experimentMode: state.experimentMode,

            timestamp: new Date().toISOString(),

            // Input data provided to the models

            inputContext: state.current.context,

            overseerContext,

            // Generated narrative

            situation:
                state.current.narrator.content,

            npc:
                state.current.npc.content,

            // Human interaction

            playerChoice,

            // Overseer output

            analysis:
                overseer.content,

            // Model information

            models: {
                narrator:
                    state.current.narrator.model,

                npc:
                    state.current.npc.model,

                overseer:
                    overseer.model
            },

            // Timing for this round and its decision.
            // Next-round timing is added after the transaction succeeds.
            performance: {
                narrator: state.current.narrator.performance,
                npc: state.current.npc.performance,
                overseer: overseer.performance,
                roundGenerationMs: state.current.roundGenerationMs,
                executionStrategy: parallel ? "parallel" : "sequential"
            },

            // Token usage and API costs

            usage: {
                narrator:
                    state.current.narrator.usage,

                npc:
                    state.current.npc.usage,

                overseer:
                    overseer.usage
            }
        };


        // ====================================
        // 7. UPDATE MEMORY
        // ====================================

        const updatedHistory = [
            ...state.history,
            event
        ];


        // ====================================
        // 8. ENDING GENERATION
        // ====================================

        if (state.round >= state.maxRounds) {

            console.log(
                "[GAME] Generating final ending..."
            );

            const ending = await generateEnding(
                updatedHistory.map(event => ({
                    round: event.round,
                    situation: event.situation,
                    npc: event.npc,
                    playerChoice: event.playerChoice,
                    analysis: event.analysis
                }))
            );

            event.performance.ending = ending.performance;
            event.performance.decisionProcessingMs =
                Math.round(performance.now() - decisionStartedAt);

            console.log("[PERFORMANCE] Decision", JSON.stringify({
                mode: state.experimentMode,
                round: state.round,
                strategy: event.performance.executionStrategy,
                durationMs: event.performance.decisionProcessingMs
            }));

            state.history = updatedHistory;
            state.ending = ending;
            state.status = "completed";

            console.log("[GAME] Session completed.");

            return publicState(state);
        }


        // ====================================
        // 9. GENERATIVE FEEDBACK LOOP
        // ====================================

        const nextState = {
            ...state,

            round: state.round + 1,

            history: updatedHistory
        };

        // Generate the next round according
        // to the selected experimental mode

        if (!parallel) {
            nextRound = await generateRound(nextState, onNarrative);
        }

        event.performance.nextRoundGenerationMs = nextRound.roundGenerationMs;
        event.performance.decisionProcessingMs =
            Math.round(performance.now() - decisionStartedAt);

        console.log("[PERFORMANCE] Decision", JSON.stringify({
            mode: state.experimentMode,
            round: state.round,
                strategy: event.performance.executionStrategy,
            durationMs: event.performance.decisionProcessingMs
        }));

        // Commit changes only after generation
        // has completed successfully

        state.history = updatedHistory;
        state.round = nextState.round;
        state.current = nextRound;

        return publicState(state);

    } finally {

        state.busy = false;
    }
}


// ========================================
// 10. EXPORT FUNCTIONS
// ========================================

module.exports = {
    startGame,
    processChoice
};
