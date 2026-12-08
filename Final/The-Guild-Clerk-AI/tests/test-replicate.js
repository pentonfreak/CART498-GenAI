
require("dotenv").config();

async function testReplicate() {

    const token = process.env.REPLICATE_API_TOKEN;

    if (!token) {
        console.error("Replicate API token is missing.");
        return;
    }

    try {

        const response = await fetch(
            "https://api.replicate.com/v1/account",
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        if (!response.ok) {
            throw new Error(
                `HTTP Error: ${response.status}`
            );
        }

        console.log("============================");
        console.log("REPLICATE API CONNECTION");
        console.log("============================");
        console.log("Status: ONLINE");
        console.log("Authentication: SUCCESS");
        console.log(
            "Model:",
            process.env.ILLUSTRATOR_MODEL
        );
        console.log("============================");

    } catch (error) {

        console.error(
            "Replicate connection failed:",
            error.message
        );

    }
}

testReplicate();
