
// OpenRouter API Service

const { performance } = require("node:perf_hooks");

const API_URL =
    "https://openrouter.ai/api/v1/chat/completions";

async function generateCompletion({
    model,
    agent = "Unknown",
    systemPrompt,
    userPrompt,
    temperature = 0.8,
    maxTokens = 1000,
    reasoningEffort = "default"
}) {
    if (!["default", "minimal", "low", "medium", "high"].includes(reasoningEffort)) {
        throw new Error("Invalid reasoning effort.");
    }
    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
        throw new Error("OpenRouter API key is missing.");
    }

    const startedAt = performance.now();
    let data;
    let status = "failed";
    let httpStatus = null;

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: model,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt }
                ],
                temperature: temperature,
                max_tokens: maxTokens,
                ...(reasoningEffort === "default" ? {} : {
                    reasoning: { effort: reasoningEffort },
                    provider: { require_parameters: true }
                })
            }),
            signal: AbortSignal.timeout(60000)
        });

        httpStatus = response.status;
        data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(
                data.error?.message || `OpenRouter error: ${response.status}`
            );
        }

        const content = data.choices?.[0]?.message?.content;

        if (!content) {
            throw new Error("The AI returned an empty response.");
        }

        status = "success";
        const metrics = buildMetrics({
            agent, model, data, startedAt, status, httpStatus, reasoningEffort
        });

        console.log("[PERFORMANCE]", JSON.stringify(metrics));

        return {
            model: data.model || model,
            content,
            usage: data.usage,
            performance: metrics
        };
    } catch (error) {
        const metrics = buildMetrics({
            agent, model, data, startedAt, status, httpStatus, reasoningEffort
        });
        // Do not log API keys, prompts, or raw provider responses.
        console.log("[PERFORMANCE]", JSON.stringify(metrics));
        error.performance = metrics;
        throw error;
    }
}

// Missing provider usage is unknown, not zero.
function buildMetrics({ agent, model, data, startedAt, status, httpStatus, reasoningEffort }) {
    const usage = data?.usage;
    const known = value => Number.isFinite(value) ? value : null;

    return {
        agent,
        model: data?.model || model,
        requestedReasoningEffort: reasoningEffort,
        status,
        httpStatus,
        durationMs: Math.round(performance.now() - startedAt),
        promptTokens: known(usage?.prompt_tokens),
        completionTokens: known(usage?.completion_tokens),
        reasoningTokens: known(usage?.completion_tokens_details?.reasoning_tokens),
        totalTokens: known(usage?.total_tokens),
        costUSD: known(usage?.cost)
    };
}

module.exports = { generateCompletion };
