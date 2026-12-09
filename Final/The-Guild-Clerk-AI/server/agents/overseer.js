
// AI Agent 3 - Panopticon Overseer

const fs = require("fs");
const path = require("path");

const {
    generateCompletion
} = require("../services/openrouter");

const systemPrompt = fs.readFileSync(
    path.join(__dirname, "../prompts/overseer.txt"),
    "utf-8"
);

async function analyzeDecision(
    situation,
    npcData,
    playerChoice,
    worldState = {}
) {

    const userPrompt = `
CURRENT SITUATION:

${situation}

NPC AND AVAILABLE CHOICES:

${JSON.stringify(npcData, null, 2)}

PLAYER'S SELECTED CHOICE:

${JSON.stringify(playerChoice, null, 2)}

WORLD STATE AND PREVIOUS EVENTS:

${JSON.stringify(worldState, null, 2)}

Analyze the player's in-game decision.

Generate a fictional behavioral profile,
a prediction of future behavior,
a narrative consequence, and a recommendation
for the next event.

Return only valid JSON.
`;

    const result = await generateCompletion({
        agent: "Overseer",
        model: process.env.OVERSEER_MODEL,
        systemPrompt: systemPrompt,
        userPrompt: userPrompt,
        temperature: 0.4,
        maxTokens: 1600
    });

    const cleanedContent = result.content
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");

    let analysis;

    try {
        analysis = JSON.parse(cleanedContent);
    } catch {
        throw new Error(
            "Overseer returned invalid JSON."
        );
    }

    // Validate fictional behavioral indicators

    const profile = analysis?.behavioralProfile;

    const requiredScores = [
        "loyalty",
        "independence",
        "privacyAwareness",
        "financialMotivation"
    ];

    const validScores = profile &&
        requiredScores.every((key) =>
            Number.isInteger(profile[key]) &&
            profile[key] >= 0 &&
            profile[key] <= 100
        );

    const validText = [
        analysis?.observation,
        analysis?.prediction?.expectedBehavior,
        analysis?.prediction?.explanation,
        analysis?.guildAssessment,
        analysis?.consequence,
        analysis?.nextEventDirection
    ].every((value) =>
        typeof value === "string" &&
        value.trim().length > 0
    );

    if (!validScores || !validText) {
        throw new Error(
            "Invalid Overseer response structure."
        );
    }

    return {
        model: result.model,
        content: analysis,
        usage: result.usage,
        performance: result.performance
    };
}

module.exports = { analyzeDecision };


// Generate the final narrative outcome

async function generateEnding(history) {

    const endingPrompt = `
You are the final narrator and surveillance
overseer of The Guild Clerk.

The player's story has reached its final round.

Your task is to generate a meaningful ending
based on the complete history of their actions.

RULES:

- Remain within the medieval fantasy setting.
- Respect all established events.
- Base the ending on the player's actual choices.
- Do not invent additional player decisions.
- Unexpected outcomes are allowed.
- Clearly conclude the current story.
- Reveal how the Guild monitored and analyzed
  the player's decisions.
- Do not present fictional behavioral scores
  as real psychological assessments.

OUTPUT FORMAT:

Ending Title:
Final Narrative:
The Guild's Judgment:
The Surveillance Revelation:

Keep the complete ending under 400 words.
`;

    const result = await generateCompletion({
        agent: "Ending",
        model: process.env.OVERSEER_MODEL,
        systemPrompt: endingPrompt,

        userPrompt: `
Complete story history:

${JSON.stringify(history, null, 2)}

Generate the final ending.
`,

        temperature: 0.7,
        maxTokens: 1200
    });

    return result;
}

module.exports.generateEnding = generateEnding;
