// Offline dependency/transaction regression tests. No AI API calls.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const world = require("../server/engine/worldState");

const source = fs.readFileSync(
    path.join(__dirname, "../server/engine/gameEngine.js"), "utf8"
);

function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

const flush = async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
};

const analysis = {
    consequence: "Increased surveillance",
    nextEventDirection: "Offer a promotion",
    behavioralProfile: { loyalty: 30 }
};
const result = (content) => ({
    content, model: "mock-model", usage: { cost: 0 },
    performance: { durationMs: 1 }
});

function harness() {
    const calls = [];
    let gate = null;
    let failNarrator = false;
    let endingInput;
    const mock = {
        "../agents/narrator": {
            async generateSituation(context) {
                calls.push({ agent: "narrator", context });
                if (failNarrator) {
                    failNarrator = false;
                    throw new Error("Narrator failed");
                }
                return result("Situation " + context.chapter);
            }
        },
        "../agents/npc": {
            async generateNPC(situation, context) {
                calls.push({ agent: "npc", context, situation });
                return result({
                    npc: { name: "Vaelen", role: "Archivist" },
                    dialogue: "Welcome",
                    choices: ["A", "B", "C"].map(id => ({ id, text: "Choice " + id }))
                });
            }
        },
        "../agents/overseer": {
            async analyzeDecision(situation, npc, choice, context) {
                calls.push({ agent: "overseer", context, choice });
                if (gate) {
                    const current = gate;
                    gate = null;
                    return current.promise;
                }
                return result(analysis);
            },
            async generateEnding(history) {
                calls.push({ agent: "ending" });
                endingInput = history;
                return result("The End");
            }
        },
        "./worldState": world,
        "node:perf_hooks": require("node:perf_hooks")
    };
    const module = { exports: {} };
    vm.runInNewContext(source, {
        module, exports: module.exports,
        require: name => {
            if (!Object.hasOwn(mock, name)) throw new Error("Unexpected import " + name);
            return mock[name];
        },
        console: { log() {} }
    });

    return {
        engine: module.exports, calls,
        holdOverseer() { gate = deferred(); return gate; },
        failNextNarrator() { failNarrator = true; },
        getEndingInput() { return endingInput; }
    };
}

const json = value => JSON.parse(JSON.stringify(value));

async function testMode(mode) {
    const h = harness();
    let game = await h.engine.startGame(mode);
    h.calls.length = 0;
    const gate = h.holdOverseer();
    const pending = h.engine.processChoice(game.sessionId, "B", 1, data => {
        h.calls.push({ agent: "narrative-event", data });
    });
    await flush();

    assert.equal(h.calls[0].agent, "overseer");
    assert.equal(h.calls.some(call => call.agent === "narrator"), mode !== "C");

    // A/B should finish generating while Overseer is still waiting.
    if (mode !== "C") assert.ok(h.calls.some(call => call.agent === "npc"));

    // Session must remain locked until analysis and generation both settle.
    await assert.rejects(
        h.engine.processChoice(game.sessionId, "A", 1),
        /being processed/
    );

    gate.resolve(result(analysis));
    game = await pending;
    assert.equal(game.round, 2);

    const narrator = h.calls.find(call => call.agent === "narrator");
    const npc = h.calls.find(call => call.agent === "npc");

    // Compare exact contexts with the original sequential construction.
    const expected = world.createWorldState(mode);
    expected.round = 2;
    expected.history = [{
        round: 1, situation: "Situation 1",
        npc: { npc: { name: "Vaelen", role: "Archivist" } },
        playerChoice: { id: "B", text: "Choice B" },
        analysis
    }];
    assert.deepEqual(json(narrator.context), json(world.getNarratorContext(expected)));
    assert.deepEqual(json(npc.context), json(world.getNPCContext(expected)));
    assert.equal(npc.situation, "Situation 2");
    const eventIndex = h.calls.findIndex(call => call.agent === "narrative-event");
    assert.ok(eventIndex > h.calls.findIndex(call => call.agent === "narrator"));
    assert.ok(eventIndex < h.calls.findIndex(call => call.agent === "npc"));
    const provisional = h.calls[eventIndex].data;
    assert.equal(provisional.round, 2);
    assert.equal(provisional.situation, "Situation 2");
    assert.equal(provisional.choices, undefined);

    // Complete all remaining decisions. Endings always depend on analysis.
    while (game.round < game.maxRounds) {
        game = await h.engine.processChoice(game.sessionId, "A", game.round);
    }
    h.calls.length = 0;
    const finalGate = h.holdOverseer();
    const final = h.engine.processChoice(game.sessionId, "C", game.round);
    await flush();
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0].agent, "overseer");
    finalGate.resolve(result(analysis));
    const finished = await final;
    assert.equal(finished.status, "completed");
    assert.equal(finished.finalReport.length, 7);
    assert.equal(finished.finalReport[0].playerChoice.id, "B");
    assert.deepEqual(json(finished.finalReport[0].analysis), json(analysis));
    assert.equal(finished.finalReport[0].performance.executionStrategy,
        mode === "C" ? "sequential" : "parallel");
    assert.equal(finished.finalReport.at(-1).performance.executionStrategy, "sequential");
    assert.equal(h.getEndingInput().length, 7);
    assert.equal(h.getEndingInput().at(-1).playerChoice.id, "C");
    assert.equal(h.getEndingInput().at(-1).analysis.consequence, analysis.consequence);
}

async function testRollback(mode, failedAgent) {
    const h = harness();
    const game = await h.engine.startGame(mode);
    const gate = h.holdOverseer();
    if (failedAgent === "narrator") h.failNextNarrator();
    const pending = h.engine.processChoice(game.sessionId, "A", 1);
    // Attach a rejection handler immediately.
    const checked = assert.rejects(pending, /failed/);
    await flush();

    // Even if Narrator already rejected, do not release the lock yet.
    await assert.rejects(
        h.engine.processChoice(game.sessionId, "B", 1),
        /being processed/
    );
    if (failedAgent === "overseer") gate.reject(new Error("Overseer failed"));
    else gate.resolve(result(analysis));
    await checked;

    // The same round remains retryable; no failed decision is committed.
    let retried = await h.engine.processChoice(game.sessionId, "B", 1);
    assert.equal(retried.round, 2);
    while (retried.status !== "completed") {
        retried = await h.engine.processChoice(retried.sessionId, "B", retried.round);
    }
    assert.equal(retried.finalReport.length, 7);
    assert.equal(retried.finalReport[0].playerChoice.id, "B");
}

async function main() {
    for (const mode of ["A", "B", "C"]) {
        await testMode(mode);
        console.log("PIPELINE MODE " + mode + ": PASSED");
    }
    for (const mode of ["A", "B"]) {
        await testRollback(mode, "narrator");
        await testRollback(mode, "overseer");
    }
    console.log("PIPELINE ROLLBACK TESTS PASSED");
    console.log("ALL PIPELINE TESTS PASSED");
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
