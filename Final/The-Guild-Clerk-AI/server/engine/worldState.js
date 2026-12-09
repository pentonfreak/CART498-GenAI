
// World State & Experimental Configuration

const { randomUUID } = require("crypto");

const MAX_ROUNDS = 7;

const CHAPTER_DIRECTIONS = {

    1: "Introduce the Guild, its daily activities and the player's duties. Keep the atmosphere welcoming.",

    2: "Introduce administrative tasks and the collection of adventurers' information.",

    3: "Gradually introduce suspicious records, unusual requests or hidden institutional practices.",

    4: "Explore how information creates economic and political power.",

    5: "Introduce behavioral prediction, surveillance and attempts to influence decisions.",

    6: "Increase the stakes. Explore loyalty, resistance, cooperation and moral consequences.",

    7: "Create a decisive moral dilemma. Prepare the story for its conclusion without deciding the ending."

};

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

    const context = {

        chapter: state.round,

        player: state.player,

        location: state.location,

        currentObjective: state.round === 1
            ? state.currentObjective
            : "Generate the next situation."

    };

    // Extended gameplay pacing

    if (state.maxRounds === 7) {

        context.totalChapters = state.maxRounds;

        context.narrativeDirection =
            CHAPTER_DIRECTIONS[state.round];

        context.pacingInstruction =
            "Use the narrative direction as a flexible " +
            "thematic guide. Respect available story memory, " +
            "player choices and Overseer feedback. " +
            "Avoid premature conclusions and repetitive dilemmas.";

    }

    return context;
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
