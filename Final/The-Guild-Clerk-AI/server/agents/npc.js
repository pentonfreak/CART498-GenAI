
// AI Agent 2 - NPC Manager

const fs = require("fs");
const path = require("path");

const {
    generateCompletion
} = require("../services/openrouter");

const systemPrompt = fs.readFileSync(
    path.join(__dirname, "../prompts/npc.txt"),
    "utf-8"
);

async function generateNPC(situation, worldState = {}, options = {}) {
    const reasoningEffort = options.reasoningEffort ??
        (process.env.NPC_REASONING_EFFORT?.trim().toLowerCase() || "default");

    const userPrompt = `
Current situation from the Narrator:

${situation}

Current world state:

${JSON.stringify(worldState, null, 2)}

Create an NPC, dialogue, and three meaningful
choices based on this situation.

Return only valid JSON.
`;

    const result = await generateCompletion({
        agent: "NPC Manager",
        model: process.env.NPC_MODEL,
        systemPrompt: systemPrompt,
        userPrompt: userPrompt,
        temperature: 0.8,
        maxTokens: 2500,
        reasoningEffort
    });

    const cleanedContent = result.content
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");

    // Keep usage and latency even if the model produces invalid JSON.
    function invalidNPC(message) {
        return Object.assign(new Error(message), {
            performance: result.performance,
            output: result.content
        });
    }

    let parsedContent;

    try {
        parsedContent = JSON.parse(cleanedContent);
    } catch {
        throw invalidNPC("NPC Manager returned invalid JSON.");
    }

    // Validate the generated content
    if (
        !parsedContent?.npc ||
        typeof parsedContent.npc.name !== "string" ||
        typeof parsedContent.dialogue !== "string" ||
        !Array.isArray(parsedContent.choices) ||
        parsedContent.choices.length !== 3 ||
        !parsedContent.choices.every((choice, index) =>
            choice?.id === ["A", "B", "C"][index] &&
            typeof choice.text === "string" &&
            choice.text.trim().length > 0
        )
    ) {
        throw invalidNPC("Invalid NPC response structure.");
    }

    return {
        model: result.model,
        content: parsedContent,
        usage: result.usage,
        performance: result.performance
    };
}

module.exports = { generateNPC };
