
// World State & Experimental Configuration

const { randomUUID } = require("crypto");

const MAX_ROUNDS = 3;

// Experimental conditions

const EXPERIMENT_MODES = {
    A: {
        name: "Baseline",
        memory: false,
        feedback: false
    },

    B: {
        name: "Memory Only",
        memory: true,
        feedback: false
    },

    C: {
        name: "Full System",
        memory: true,
        feedback: true
    }
};

function createWorldState(mode = "C") {

    if (!Object.hasOwn(EXPERIMENT_MODES, mode)) {
        const error = new Error("Invalid experiment mode.");
        error.status = 400;
        throw error;
    }

    return {
        sessionId: randomUUID(),

        experimentMode: mode,
        experiment: { ...EXPERIMENT_MODES[mode] },

        round: 1,
        maxRounds: MAX_ROUNDS,
        status: "playing",
        busy: false,

        player: {
            name: "Clerk 071",
            role: "Junior Clerk",
            gold: 150
        },

        location: "Adventurer's Guild",

        currentObjective:
            "Begin your first day working for the Guild.",

        history: [],
        current: null,
        ending: null,

        createdAt: new Date().toISOString()
    };
}


// Basic context available in every mode

function getBaseContext(state) {

    return {
        chapter: state.round,

        player: state.player,
        location: state.location,

        currentObjective: state.round === 1
            ? state.currentObjective
            : "Generate the next situation."
    };
}


// Public narrative memory

function getNarrativeMemory(state) {

    return state.history.map(event => ({
        round: event.round,
        situation: event.situation,
        npc: event.npc.npc,
        playerChoice: event.playerChoice
    }));
}


// Complete context for Overseer analysis

function getStoryContext(state) {

    return {
        ...getBaseContext(state),

        previousEvents: state.history.map(event => ({
            round: event.round,
            situation: event.situation,
            npc: event.npc.npc,
            playerChoice: event.playerChoice,
            consequence: event.analysis.consequence
        })),

        nextEventDirection:
            state.history.at(-1)?.analysis.nextEventDirection
            || null,

        behavioralProfile:
            state.history.at(-1)?.analysis.behavioralProfile
            || null
    };
}


// Experimental context for Narrator

function getNarratorContext(state) {

    // Mode A: No memory

    if (!state.experiment.memory) {

        return {
            ...getBaseContext(state),
            previousEvents: []
        };
    }

    // Mode B: Memory without Overseer feedback

    if (!state.experiment.feedback) {

        return {
            ...getBaseContext(state),
            previousEvents: getNarrativeMemory(state)
        };
    }

    // Mode C: Memory and Overseer feedback

    return getStoryContext(state);
}


// Experimental context for NPC Manager

function getNPCContext(state) {

    return {
        chapter: state.round,
        location: state.location,

        previousEvents: state.experiment.memory
            ? getNarrativeMemory(state)
            : []
    };
}


module.exports = {
    EXPERIMENT_MODES,
    createWorldState,
    getStoryContext,
    getNarratorContext,
    getNPCContext
};
