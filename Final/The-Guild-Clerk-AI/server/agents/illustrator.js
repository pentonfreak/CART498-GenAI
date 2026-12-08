
// AI Agent 4 - The Illustrator

const fs = require("fs/promises");
const path = require("path");
const { randomUUID } = require("crypto");

const {
    generateCompletion
} = require("../services/openrouter");

const {
    generateImage
} = require("../services/replicate");

async function illustrateScene(narrative) {

    // Load the artistic direction

    const systemPrompt = await fs.readFile(
        path.join(__dirname, "../prompts/illustrator.txt"),
        "utf-8"
    );

    // Convert narrative into an image prompt

    const visualPrompt = await generateCompletion({
        model: process.env.NARRATOR_MODEL,
        systemPrompt,

        userPrompt: `
SOURCE NARRATIVE:

${narrative}

Translate this narrative into an image prompt.
Preserve its most important visual elements.
`,

        temperature: 0.6,
        maxTokens: 200
    });

    // Generate an image using Stable Diffusion XL

    const result = await generateImage(
        visualPrompt.content
    );

    // Download the generated image

    const response = await fetch(result.imageUrl, {
        signal: AbortSignal.timeout(30000)
    });

    if (!response.ok) {
        throw new Error("Failed to download generated image.");
    }

    const imageTypes = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp"
    };

    const contentType = response.headers
        .get("content-type")
        ?.split(";")[0]
        .trim();

    const extension = imageTypes[contentType];

    if (!extension) {
        throw new Error("Unsupported image format.");
    }

    const imageBuffer = Buffer.from(
        await response.arrayBuffer()
    );

    // Create an output directory

    const outputDirectory = path.join(
        __dirname,
        "../../public/generated"
    );

    await fs.mkdir(outputDirectory, {
        recursive: true
    });

    // Save the generated artwork

    const filename = `${randomUUID()}.${extension}`;

    await fs.writeFile(
        path.join(outputDirectory, filename),
        imageBuffer
    );

    // Return data for the frontend and experiments

    return {
        model: result.model,
        predictionId: result.predictionId,

        sourceNarrative: narrative,

        promptModel: visualPrompt.model,
        prompt: visualPrompt.content,
        promptUsage: visualPrompt.usage,

        imageUrl: `/generated/${filename}`,

        metrics: result.metrics
    };
}

module.exports = { illustrateScene };
