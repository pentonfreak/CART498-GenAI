// Offline regression test: no network calls and no API credits consumed.
const assert = require("node:assert/strict");
const { generateCompletion } = require("../server/services/openrouter");

async function main() {
    const originalFetch = global.fetch;
    const originalKey = process.env.OPENROUTER_API_KEY;
    const originalLog = console.log;
    const logs = [];
    let captured;

    try {
        process.env.OPENROUTER_API_KEY = "test-only";
        console.log = (...args) => logs.push(args);
        global.fetch = async (url, options) => {
            captured = JSON.parse(options.body);
            return {
                status: 200,
                ok: true,
                json: async () => ({
                    model: "mock-model",
                    choices: [{ message: { content: "Test narrative" } }],
                    usage: {
                        prompt_tokens: 20,
                        completion_tokens: 10,
                        total_tokens: 30,
                        completion_tokens_details: { reasoning_tokens: 0 },
                        cost: 0
                    }
                })
            };
        };

        const input = {
            agent: "Narrator", model: "mock-model",
            systemPrompt: "Test system", userPrompt: "Test user",
            temperature: 0.8, maxTokens: 700
        };
        const result = await generateCompletion(input);
        assert.equal(result.content, "Test narrative");
        assert.equal(result.performance.agent, "Narrator");
        assert.equal(result.performance.status, "success");
        assert.ok(result.performance.durationMs >= 0);
        assert.equal(result.performance.totalTokens, 30);
        assert.equal(result.performance.reasoningTokens, 0);
        assert.equal(result.performance.costUSD, 0);
        assert.equal(captured.max_tokens, 700);
        assert.equal(captured.temperature, 0.8);
        assert.equal(captured.messages[1].content, "Test user");
        assert.equal(captured.agent, undefined);
        assert.equal(captured.reasoning, undefined);
        assert.equal(captured.provider, undefined);
        assert.equal(result.performance.requestedReasoningEffort, "default");

        const reduced = await generateCompletion({
            ...input, reasoningEffort: "low"
        });
        assert.equal(captured.reasoning.effort, "low");
        assert.equal(captured.provider.require_parameters, true);
        assert.equal(reduced.performance.requestedReasoningEffort, "low");
        assert.equal(captured.max_tokens, 700);
        await assert.rejects(() => generateCompletion({
            ...input, reasoningEffort: "none"
        }), /Invalid reasoning effort/);

        global.fetch = async () => ({
            ok: true, status: 200,
            json: async () => ({
                choices: [{ message: { content: "No usage" } }]
            })
        });
        const missing = await generateCompletion(input);
        assert.equal(missing.performance.costUSD, null);
        assert.equal(missing.performance.totalTokens, null);

        global.fetch = async () => ({
            ok: false, status: 429,
            json: async () => ({ error: { message: "Rate limited" } })
        });
        await assert.rejects(() => generateCompletion(input), /Rate limited/);
        const failure = JSON.parse(logs.at(-1)[1]);
        assert.equal(failure.status, "failed");
        assert.equal(failure.httpStatus, 429);
        assert.equal(failure.costUSD, null);
        assert.ok(!JSON.stringify(logs).includes("test-only"));
        assert.ok(!JSON.stringify(logs).includes("Test user"));
    } finally {
        global.fetch = originalFetch;
        console.log = originalLog;
        if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
        else process.env.OPENROUTER_API_KEY = originalKey;
    }

    console.log("PERFORMANCE MONITORING TESTS PASSED");
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
