
const assert = require("node:assert/strict");

const {
    createWorldState,
    getStoryContext,
    getNarratorContext,
    getNPCContext
} = require("../server/engine/worldState");

const sampleEvent = {
    round: 1,
    situation: "Clerk discovers confidential records.",

    npc: {
        npc: {
            name: "Master Vaelen",
            role: "Chief Archivist"
        }
    },

    playerChoice: {
        id: "B",
        text: "Confront Vaelen."
    },

    analysis: {
        consequence: "Increased surveillance.",
        nextEventDirection: "Offer a promotion.",

        behavioralProfile: {
            loyalty: 30,
            independence: 85,
            privacyAwareness: 90,
            financialMotivation: 40
        }
    }
};

for (const mode of ["A", "B", "C"]) {

    const state = createWorldState(mode);

    state.round = 2;
    state.history.push(sampleEvent);

    const narrator = getNarratorContext(state);
    const npc = getNPCContext(state);
    const overseer = getStoryContext(state);

    assert.equal(state.history.length, 1);
    assert.equal(overseer.previousEvents.length, 1);

    assert.equal(
        narrator.previousEvents.length,
        mode === "A" ? 0 : 1
    );

    assert.equal(
        npc.previousEvents.length,
        mode === "A" ? 0 : 1
    );

    if (mode === "C") {

        assert.ok(narrator.behavioralProfile);
        assert.ok(narrator.nextEventDirection);
        assert.ok(narrator.previousEvents[0].consequence);

    } else {

        assert.equal(narrator.behavioralProfile, undefined);
        assert.equal(narrator.nextEventDirection, undefined);

        assert.ok(
            narrator.previousEvents.every(
                event => event.consequence === undefined
            )
        );
    }

    console.log(`MODE ${mode}: PASSED`);
}

console.log("ALL EXPERIMENTAL MODE TESTS PASSED.");
