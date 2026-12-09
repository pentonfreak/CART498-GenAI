// Separate NPC microbenchmark. Uses frozen historical inputs, never
// changes controlled-results and never calls Narrator/Overseer/SDXL.
require("dotenv").config();
const fs = require("node:fs/promises");
const path = require("node:path");
const { generateNPC } = require("../server/agents/npc");

const levels = ["default", "low", "minimal"];
const fixturePath = path.join(__dirname, "controlled-results",
    "2026-12-08T17-18-42-229Z", "mode-C-trial-1.json");

async function main() {
    const trials = Number(process.argv[2] || 2);
    if (!Number.isInteger(trials) || trials < 1 || trials > 5) {
        throw new Error("Choose 1–5 trials per effort.");
    }

    const fixture = JSON.parse((await fs.readFile(fixturePath, "utf8")).replace(/^\uFEFF/, ""));
    const { npcNarrativeInput, npcContext } = fixture.input;
    if (!npcNarrativeInput || !npcContext) throw new Error("Invalid benchmark fixture.");
    if (process.env.NPC_MODEL !== fixture.output.npc.model) {
        throw new Error("NPC_MODEL must match the historical fixture model: " + fixture.output.npc.model);
    }

    const dir = path.join(__dirname, "reasoning-results",
        new Date().toISOString().replace(/[:.]/g, "-"));
    await fs.mkdir(dir, { recursive: true });
    const rows = [];
    for (let trial = 1; trial <= trials; trial++) {
        // Rotate the order to reduce fixed-order effects.
        const offset = (trial - 1) % levels.length;
        const order = [...levels.slice(offset), ...levels.slice(0, offset)];
        for (const effort of order) {
            let row;
            try {
                const output = await generateNPC(npcNarrativeInput, npcContext, {
                    reasoningEffort: effort
                });
                row = {
                    trial, effort, status: "success",
                    model: output.model, performance: output.performance,
                    usage: output.usage, output: output.content
                };
            } catch (error) {
                row = {
                    trial, effort, status: "failed",
                    error: error.message, performance: error.performance ?? null,
                    output: error.output ?? null
                };
            }
            rows.push(row);
            await fs.writeFile(path.join(dir, effort + "-" + trial + ".json"),
                JSON.stringify(row, null, 2));
            console.log("[NPC BENCHMARK]", JSON.stringify({
                trial, effort, status: row.status,
                durationMs: row.performance?.durationMs ?? null,
                reasoningTokens: row.performance?.reasoningTokens ?? null,
                costUSD: row.performance?.costUSD ?? null,
                error: row.error
            }));
        }
    }

    const mean = values => values.length && values.every(Number.isFinite)
        ? values.reduce((a, b) => a + b, 0) / values.length : null;
    const summary = levels.map(effort => {
        const all = rows.filter(row => row.effort === effort);
        const successful = all.filter(row => row.status === "success");
        return {
            effort, attempts: all.length, validOutputs: successful.length,
            meanSuccessDurationMs: mean(successful.map(row => row.performance?.durationMs)),
            meanSuccessReasoningTokens: mean(successful.map(row => row.performance?.reasoningTokens)),
            meanSuccessCostUSD: mean(successful.map(row => row.performance?.costUSD)),
            totalReportedCostUSD: all.every(row => Number.isFinite(row.performance?.costUSD))
                ? all.reduce((sum, row) => sum + row.performance.costUSD, 0) : null
        };
    });
    await fs.writeFile(path.join(dir, "summary.json"), JSON.stringify({
        fixture: path.relative(__dirname, fixturePath),
        model: process.env.NPC_MODEL, trialsPerEffort: trials,
        summary, input: { npcNarrativeInput, npcContext },
        note: "Success means existing NPC JSON validation passed; assess narrative quality manually."
    }, null, 2));
    console.table(summary);
    console.log("Benchmark saved:", dir);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
