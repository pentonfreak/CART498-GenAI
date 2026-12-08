
// The Guild Clerk - Game Engine
// Version 1.0.6 - Experimental Control System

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

async function generateRound(state) {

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

    // AI 2 - NPC Manager

    const npc = await generateNPC(
        narrator.content,
        npcContext
    );

    return {
        narrator,
        npc,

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

async function startGame(mode = "C") {

    const state = createWorldState(mode);

    console.log(
        `[GAME] Starting session ${state.sessionId}`
    );

    console.log(
        `[EXPERIMENT] Mode ${mode}: ` +
        state.experiment.name
    );

    state.current = await generateRound(state);

    sessions.set(state.sessionId, state);

    return publicState(state);
}


// ========================================
// 5. PROCESS PLAYER DECISION
// ========================================

async function processChoice(
    sessionId,
    choiceId,
    round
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

    try {

        console.log(
            `[GAME] Round ${state.round} - ` +
            `Choice ${choiceId}`
        );

        // Prepare Overseer context

        const overseerContext =
            getStoryContext(state);

        // AI 3 - Overseer

        const overseer = await analyzeDecision(
            state.current.narrator.content,
            state.current.npc.content,
            playerChoice,
            overseerContext
        );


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

        const nextRound = await generateRound(
            nextState
        );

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
