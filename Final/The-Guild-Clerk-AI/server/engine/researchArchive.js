// Local, server-owned research backup. Never served by express.static.
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function saveCompletedResearch(game, directory) {
    if (!UUID.test(game?.sessionId || "") ||
        !["A", "B", "C"].includes(game.experimentMode) ||
        game.status !== "completed" ||
        !Number.isInteger(game.maxRounds) ||
        game.round !== game.maxRounds ||
        game.finalReport?.length !== game.maxRounds ||
        !game.finalReport.every((event, index) => event.round === index + 1) ||
        typeof game.ending !== "string") {
        throw new Error("Invalid completed research session.");
    }
    const filename = "guild-mode-" + game.experimentMode + "-" + game.sessionId + ".json";
    const destination = path.join(directory, filename);
    const temporary = destination + "." + randomUUID() + ".tmp";
    // This authoritative backup contains the engine data, not the
    // browser's asynchronous artwork metadata. Keep the manual export too.
    const snapshot = { success: true, ...game, archiveType: "server-gameplay" };
    const contents = JSON.stringify({
        ...snapshot, archivedAt: new Date().toISOString()
    }, null, 2);
    await fs.mkdir(directory, { recursive: true });
    try {
        await fs.writeFile(temporary, contents, { encoding: "utf8", flag: "wx" });
        try {
            // Atomic publication without overwriting another completed export.
            await fs.link(temporary, destination);
        } catch (error) {
            if (error.code !== "EEXIST") throw error;
            const previous = JSON.parse(await fs.readFile(destination, "utf8"));
            delete previous.archivedAt;
            if (JSON.stringify(previous) !== JSON.stringify(snapshot)) {
                throw new Error("Existing research archive differs; refusing to overwrite.");
            }
        }
        return filename;
    } finally {
        await fs.unlink(temporary).catch(() => {});
    }
}

module.exports = { saveCompletedResearch };
