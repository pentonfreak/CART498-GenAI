const assert = require("node:assert/strict");
const { createGameRequestRegistry } = require("../server/engine/gameRequests");
async function main() {
    const registry = createGameRequestRegistry();
    let finish, publish, calls = 0;
    const run = emit => {
        calls++;
        publish = emit;
        return new Promise(resolve => { finish = resolve; });
    };
    const events = [];
    const first = registry.execute("id", "start", run, data => events.push(data));
    await Promise.resolve();
    publish({ round: 1 });
    first.unsubscribe();
    const retry = registry.execute("id", "start", run, data => events.push(data));
    finish({ round: 1 });
    await Promise.all([first.promise, retry.promise]);
    await registry.execute("id", "start", run, data => events.push(data)).promise;
    assert.equal(calls, 1);
    assert.equal(events.length, 3);
    assert.throws(() => registry.execute("id", "other", run, () => {}), /already used/);
    await assert.rejects(registry.execute("bad", "start", async () => {
        throw new Error("failed");
    }, () => {}).promise, /failed/);
    assert.equal(await registry.execute("bad", "start", async () => 42, () => {}).promise, 42);
    console.log("GAME REQUEST REPLAY TESTS PASSED");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
