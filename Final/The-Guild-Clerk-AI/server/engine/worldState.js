
// World State and Memory System

const { randomUUID } = require("crypto");

const MAX_ROUNDS = 3;

function createWorldState() {
    return {
        sessionId: randomUUID(),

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

function getStoryContext(state) {

    return {
        chapter: state.round,

        player: state.player,
        location: state.location,

        currentObjective: state.currentObjective,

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

module.exports = {
    createWorldState,
    getStoryContext
};
