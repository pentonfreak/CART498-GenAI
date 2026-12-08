
// OpenRouter API Service

const API_URL =
    "https://openrouter.ai/api/v1/chat/completions";

async function generateCompletion({
    model,
    systemPrompt,
    userPrompt,
    temperature = 0.8,
    maxTokens = 1000
}) {
    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
        throw new Error("OpenRouter API key is missing.");
    }

    const response = await fetch(API_URL, {
        method: "POST",

        headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json"
        },

        body: JSON.stringify({
            model: model,

            messages: [
                {
                    role: "system",
                    content: systemPrompt
                },
                {
                    role: "user",
                    content: userPrompt
                }
            ],

            temperature: temperature,
            max_tokens: maxTokens
        }),

        signal: AbortSignal.timeout(60000)
    });

    const data = await response.json();

    if (!response.ok || data.error) {
        throw new Error(
            data.error?.message ||
            `OpenRouter error: ${response.status}`
        );
    }

    const content = data.choices?.[0]?.message?.content;

    if (!content) {
        throw new Error("The AI returned an empty response.");
    }

    return {
        model: data.model || model,
        content: content,
        usage: data.usage
    };
}

module.exports = { generateCompletion };
