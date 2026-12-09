
// Replicate API Service
// Stable Diffusion XL

const API_URL =
    "https://api.replicate.com/v1/predictions";

async function generateImage(prompt) {

    const token = process.env.REPLICATE_API_TOKEN;
    const model = process.env.ILLUSTRATOR_MODEL;

    if (!token) {
        throw new Error("Replicate API token is missing.");
    }

    if (!model) {
        throw new Error("Illustrator model is missing.");
    }

    const headers = {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
    };

    // Send image generation request

    const response = await fetch(API_URL, {
        method: "POST",

        headers: {
            ...headers,
            Prefer: "wait=30",
            "Cancel-After": "3m"
        },

        body: JSON.stringify({
            version: model,

            input: {
                prompt,

                negative_prompt:
                    "photorealistic, photography, 3D render, CGI, " +
                    "anime, cartoon, glossy digital art, oil painting, " +
                    "neon colors, oversaturated colors, modern clothing, " +
                    "modern architecture, blurry, low quality, " +
                    "bad anatomy, extra fingers, distorted faces, " +
                    "text, watermark, logo, decorative border",

                width: 1024,
                height: 576,
                num_outputs: 1,
                num_inference_steps: 25,
                guidance_scale: 7.5
            }
        }),

        signal: AbortSignal.timeout(60000)
    });

    let prediction = await response.json();

    if (!response.ok) {
        throw new Error(
            prediction.detail ||
            `Replicate error: ${response.status}`
        );
    }

    // Wait for the image to finish generating

    const deadline = Date.now() + 180000;

    while (
        prediction.status === "starting" ||
        prediction.status === "processing"
    ) {

        if (Date.now() > deadline) {
            throw new Error("Image generation timed out.");
        }

        await new Promise(resolve =>
            setTimeout(resolve, 2000)
        );

        const result = await fetch(
            `${API_URL}/${prediction.id}`,
            {
                headers,
                signal: AbortSignal.timeout(15000)
            }
        );

        if (!result.ok) {
            throw new Error(
                `Prediction error: ${result.status}`
            );
        }

        prediction = await result.json();
    }

    // Check the generation result

    if (prediction.status !== "succeeded") {
        throw new Error(
            prediction.error ||
            `Image generation failed: ${prediction.status}`
        );
    }

    const imageUrl = Array.isArray(prediction.output)
        ? prediction.output[0]
        : prediction.output;

    if (typeof imageUrl !== "string") {
        throw new Error("No image was generated.");
    }

    return {
        model,
        predictionId: prediction.id,
        imageUrl,
        metrics: prediction.metrics
    };
}

module.exports = { generateImage };
