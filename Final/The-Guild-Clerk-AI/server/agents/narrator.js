
// AI Agent 1 - Narrative Generator

const fs = require("fs");
const path = require("path");

const {
    generateCompletion
} = require("../services/openrouter");

const systemPrompt = fs.readFileSync(
    path.join(__dirname, "../prompts/narrator.txt"),
    "utf-8"
);

async function generateSituation(worldState = {}) {

    const userPrompt = `
Current world state:

${JSON.stringify(worldState, null, 2)}

Generate the next situation in the story.

Follow the established rules and maintain
continuity with previous events.
`;

    const result = await generateCompletion({
        agent: "Narrator",
        model: process.env.NARRATOR_MODEL,
        systemPrompt: systemPrompt,
        userPrompt: userPrompt,
        temperature: 0.8,
        maxTokens: 700
    });

    return result;
}

module.exports = { generateSituation };
