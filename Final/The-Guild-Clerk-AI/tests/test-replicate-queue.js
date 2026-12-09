const assert = require("node:assert/strict");
const { createPredictionQueue } = require("../server/services/replicate");

const response = (status = 200, retryAfter = null) => ({
    status,
    headers: { get: () => retryAfter },
    body: { cancel: async () => {} }
});

async function test() {
    let clock = 0;
    let starts = [];
    const timing = {
        now: () => clock,
        sleep: async ms => { clock += ms; }
    };
    const responses = [response(429, "1"), response(), response(), response()];
    let queue = createPredictionQueue({
        ...timing,
        send: async () => {
            starts.push(clock);
            return responses.shift();
        }
    });
    const results = await Promise.all([queue({}), queue({}), queue({})]);
    assert.deepEqual(starts, [0, 11000, 22000, 33000]);
    assert.ok(results.every(result => result.status === 200));

    clock = 0;
    starts = [];
    let calls = 0;
    queue = createPredictionQueue({
        ...timing,
        send: async () => {
            starts.push(clock);
            if (calls++ === 0) throw new Error("Network failure");
            return response();
        }
    });
    const settled = await Promise.allSettled([queue({}), queue({})]);
    assert.equal(settled[0].status, "rejected");
    assert.equal(settled[1].status, "fulfilled");
    assert.deepEqual(starts, [0, 11000]);

    clock = 0;
    starts = [];
    queue = createPredictionQueue({
        ...timing,
        send: async () => {
            starts.push(clock);
            return response(429, "15");
        }
    });
    assert.equal((await queue({})).status, 429);
    assert.deepEqual(starts, [0, 15000, 30000]);

    console.log("REPLICATE QUEUE TESTS PASSED");
}

test().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
