
// ==========================================
// THE GUILD CLERK - AI EDITION
// CART 498 - Generative AI Final Project
// ==========================================

// 1. Import dependencies
const express = require("express");
const dotenv = require("dotenv");
const path = require("path");

// 2. Load environment variables
dotenv.config();

// 3. Initialize Express
const app = express();
const PORT = process.env.PORT || 3000;

// 4. Middleware
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

// Disable unnecessary server information
app.disable("x-powered-by");

// 5. Serve frontend files
app.use(express.static(path.join(__dirname, "public")));

// 6. Health check
app.get("/api/health", (req, res) => {
    res.json({
        status: "online",
        project: "The Guild Clerk - AI Edition",
        version: "1.0.0",
        timestamp: new Date().toISOString()
    });
});

// ==========================================
// AI AGENT ROUTES
// ==========================================

// AI 1 - Narrative Generator
// To be implemented

// AI 2 - NPC Generator
// To be implemented

// AI 3 - Panopticon Overseer
// To be implemented

// AI 4 - Image Generator
// To be implemented

// ==========================================
// ERROR HANDLING
// ==========================================

// Unknown API routes
app.use("/api", (req, res) => {
    res.status(404).json({
        error: "API endpoint not found"
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error(err.message);

    res.status(err.status || 500).json({
        error: "The Guild server could not process the request."
    });
});

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, () => {
    console.log("====================================");
    console.log(" THE GUILD CLERK - AI EDITION");
    console.log("====================================");
    console.log(" Server status: ONLINE");
    console.log(` Server: http://localhost:${PORT}`);
    console.log(` Health: http://localhost:${PORT}/api/health`);
    console.log("====================================");
});
