// Offline regression: browser session isolation + real local archive files.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { saveCompletedResearch } = require("../server/engine/researchArchive");
const browser = require("../public/js/research-session");

function fixture(n) {
    return {
        sessionId: "00000000-0000-4000-8000-" + String(n).padStart(12, "0"),
        experimentMode: "C", status: "completed", round: 7, maxRounds: 7,
        ending: "Ending " + n,
        finalReport: Array.from({length: 7}, (_, i) => ({round: i + 1, playerChoice: {id: n === 1 ? "A" : "B"}}))
    };
}
async function main() {
    const storage = new Map();
    storage.setItem = storage.set.bind(storage);
    storage.getItem = storage.get.bind(storage);
    const games = [fixture(1), fixture(2), fixture(3)];
    storage.setItem("guild-ending", JSON.stringify(games[0]));
    const urls = games.map(game => browser.save(storage, game));
    assert.equal(new Set(urls).size, 3);
    const query = url => url.slice(url.indexOf("?"));
    for (let i = 0; i < games.length; i++) {
        const game = browser.load(storage, query(urls[i]));
        assert.deepEqual(game, games[i]);
        const exported = browser.exportReport(game, null, query(urls[i]));
        assert.ok(exported.filename.includes(game.sessionId));
        assert.equal(exported.data.ending, game.ending);
    }
    assert.throws(() => browser.load(storage, ""), /session ID/);
    assert.equal(browser.legacySession(storage, "").sessionId, games[0].sessionId);
    assert.equal(browser.recoverLegacy(storage, ""), urls[0]);
    assert.equal(browser.legacySession(storage, query(urls[1])), null);
    assert.throws(() => browser.recoverLegacy(storage, query(urls[1])), /No recoverable/);
    const empty = { getItem: () => null };
    assert.equal(browser.legacySession(empty, ""), null);
    storage.setItem("guild-ending-" + games[0].sessionId, JSON.stringify({...games[0], ending: "different"}));
    assert.throws(() => browser.recoverLegacy(storage, ""), /different snapshot/);
    assert.throws(() => browser.exportReport(games[0], null, query(urls[1])), /does not match/);
    storage.setItem("guild-ending-" + games[1].sessionId, JSON.stringify(games[0]));
    assert.throws(() => browser.load(storage, query(urls[1])), /does not match/);
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "guild-research-"));
    try {
        const names = await Promise.all(games.map(game => saveCompletedResearch(game, dir)));
        assert.equal(new Set(names).size, 3);
        for (let i = 0; i < names.length; i++) {
            const data = JSON.parse(await fs.readFile(path.join(dir, names[i]), "utf8"));
            assert.equal(data.sessionId, games[i].sessionId);
            assert.deepEqual(data.finalReport, games[i].finalReport);
            assert.equal(data.ending, games[i].ending);
        }
        const original = await fs.readFile(path.join(dir, names[0]), "utf8");
        await saveCompletedResearch(games[0], dir);
        assert.equal(await fs.readFile(path.join(dir, names[0]), "utf8"), original);
        await assert.rejects(saveCompletedResearch({...games[0], ending: "changed"}, dir), /refusing to overwrite/);
        await assert.rejects(saveCompletedResearch({...games[0], sessionId: "../bad"}, dir), /Invalid completed/);
        assert.equal((await fs.readdir(dir)).length, 3);
    } finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
    console.log("RESEARCH SESSION ISOLATION AND ARCHIVE TESTS PASSED");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
