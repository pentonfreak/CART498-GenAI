
// AI Agent 4 - The Illustrator

const { performance } = require("node:perf_hooks");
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
    const startedAt = performance.now();

    // Load the artistic direction

    const systemPrompt = await fs.readFile(
        path.join(__dirname, "../prompts/illustrator.txt"),
        "utf-8"
    );

    // Convert narrative into an image prompt

    const visualPrompt = await generateCompletion({
        agent: "Illustrator Prompt",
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

    const diffusionStartedAt = performance.now();
    const result = await generateImage(
        visualPrompt.content
    );

    const diffusionDurationMs = Math.round(performance.now() - diffusionStartedAt);

    // Download the generated image
    const downloadStartedAt = performance.now();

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

    const imagePerformance = {
        durationMs: Math.round(performance.now() - startedAt),
        prompt: visualPrompt.performance,
        diffusionDurationMs,
        downloadAndSaveMs: Math.round(performance.now() - downloadStartedAt)
    };

    console.log("[PERFORMANCE] Illustration", JSON.stringify(imagePerformance));

    // Return data for the frontend and experiments

    return {
        model: result.model,
        predictionId: result.predictionId,

        sourceNarrative: narrative,

        promptModel: visualPrompt.model,
        prompt: visualPrompt.content,
        promptUsage: visualPrompt.usage,

        imageUrl: `/generated/${filename}`,

        metrics: result.metrics,
        performance: imagePerformance
    };
}

module.exports = { illustrateScene };
