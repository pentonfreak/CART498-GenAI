
// The Guild Clerk - Game Engine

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
    getStoryContext
} = require("./worldState");

// Store active game sessions in server memory
const sessions = new Map();

function gameError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}

// Generate a complete playable round

async function generateRound(state) {

    const storyContext = getStoryContext(state);

    // AI 1 generates the situation
    const narrator = await generateSituation(
        storyContext
    );

    // Give NPC Manager the public story history,
    // without the Overseer's private directives.
    const npcContext = {
        chapter: state.round,
        location: state.location,

        previousEvents: state.history.map(event => ({
            situation: event.situation,
            npc: event.npc.npc,
            playerChoice: event.playerChoice
        }))
    };

    // AI 2 reacts to AI 1
    const npc = await generateNPC(
        narrator.content,
        npcContext
    );

    return {
        narrator,
        npc
    };
}

// Return only the information the player may see

function publicState(state) {

    const result = {
        sessionId: state.sessionId,
        round: state.round,
        maxRounds: state.maxRounds,
        status: state.status,
        player: state.player
    };

    if (state.status === "completed") {

        result.ending = state.ending.content;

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

// Start a new game

async function startGame() {

    const state = createWorldState();

    state.current = await generateRound(state);

    sessions.set(state.sessionId, state);

    return publicState(state);
}

// Process a player's decision

async function processChoice(
    sessionId,
    choiceId,
    round
) {

    const state = sessions.get(sessionId);

    if (!state) {
        throw gameError("Game session not found.", 404);
    }

    if (state.status === "completed") {
        throw gameError("The game has already ended.");
    }

    if (state.busy) {
        throw gameError("A decision is being processed.", 409);
    }

    if (round !== state.round) {
        throw gameError("Invalid or outdated round.", 409);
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

        // AI 3 analyzes the player's decision

        const overseer = await analyzeDecision(
            state.current.narrator.content,
            state.current.npc.content,
            playerChoice,
            getStoryContext(state)
        );

        const event = {
            round: state.round,

            situation: state.current.narrator.content,

            npc: state.current.npc.content,

            playerChoice,

            analysis: overseer.content,

            models: {
                narrator: state.current.narrator.model,
                npc: state.current.npc.model,
                overseer: overseer.model
            },

            usage: {
                narrator: state.current.narrator.usage,
                npc: state.current.npc.usage,
                overseer: overseer.usage
            }
        };

        // Prepare updated memory
        const updatedHistory = [
            ...state.history,
            event
        ];

        // Check whether the game should end

        if (state.round >= state.maxRounds) {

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

            return publicState(state);
        }

        // Prepare the next round
        const nextState = {
            ...state,
            round: state.round + 1,
            history: updatedHistory
        };

        // Feed Overseer's output back to Narrator
        const nextRound = await generateRound(
            nextState
        );

        // Save changes after successful generation
        state.history = updatedHistory;
        state.round = nextState.round;
        state.current = nextRound;

        return publicState(state);

    } finally {

        state.busy = false;
    }
}

module.exports = {
    startGame,
    processChoice
};
