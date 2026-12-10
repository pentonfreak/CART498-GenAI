// Explicit offline allowlist. Do not include test-replicate.js (live provider).
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const tests = [
    "test-demo-auth.js",
    "test-research-sessions.js",
    "test-research-integration.js",
    "test-game-stream.js",
    "test-performance.js",
    "test-pipeline.js",
    "test-game-requests.js",
    "test-modes.js",
    "test-replicate-queue.js"
];
for (const test of tests) {
    console.log("\n--- " + test + " ---");
    const result = spawnSync(process.execPath, [path.join(__dirname, test)], { stdio: "inherit" });
    if (result.error || result.status !== 0) {
        console.error("FAILED: " + test, result.error || "");
        process.exit(result.status || 1);
    }
}
console.log("ALL " + tests.length + " OFFLINE REGRESSION TEST SUITES PASSED");
