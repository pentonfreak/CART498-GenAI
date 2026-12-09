// Real HTTP + real engine + real filesystem; all AI providers are mocked.
// Uses a temporary archive directory, an ephemeral localhost port and no API keys.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const { randomUUID } = require("node:crypto");
const root = path.resolve(__dirname, "..");
const archive = require("../server/engine/researchArchive");
const browser = require("../public/js/research-session");

function loadWithMocks(filename, mocks, directory = path.dirname(filename)) {
    const m = { exports: {} };
    const realRequire = createRequire(filename);
    vm.runInNewContext(fsSync.readFileSync(filename, "utf8"), {
        module: m, exports: m.exports,
        require: name => Object.hasOwn(mocks, name) ? mocks[name] : realRequire(name),
        __dirname: directory, __filename: filename,
        process, console: { log() {}, error() {} }
    }, { filename });
    return m.exports;
}

async function main() {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), "guild-api-test-"));
    let listener;
    try {
        const count = { ending: 0, saves: 0 };
        let failArchive = false;
        const result = content => ({
            content, model: "mock", usage: { cost: 0 },
            performance: { durationMs: 1 }
        });
        const narrator = { generateSituation: async context => result("Situation " + context.chapter) };
        const npc = { generateNPC: async () => result({
            npc: { name: "Vaelen", role: "Archivist" },
            dialogue: "Welcome",
            choices: ["A","B","C"].map(id => ({id, text: "Choice " + id}))
        }) };
        const overseer = {
            analyzeDecision: async (_s, _n, choice) => result({
                consequence: "Consequence " + choice.id,
                nextEventDirection: "Continue " + choice.id,
                behavioralProfile: { loyalty: 50 }
            }),
            generateEnding: async history => {
                count.ending++;
                return result("Ending " + history.map(e => e.playerChoice.id).join(""));
            }
        };
        const engine = loadWithMocks(path.join(root, "server/engine/gameEngine.js"), {
            "../agents/narrator": narrator, "../agents/npc": npc, "../agents/overseer": overseer
        });
        const app = loadWithMocks(path.join(root, "server.js"), {
            dotenv: { config() {} },
            "./server/agents/narrator": narrator, "./server/agents/npc": npc,
            "./server/agents/overseer": overseer, "./server/engine/gameEngine": engine,
            "./server/agents/illustrator": { illustrateScene: async () => { throw Error("No image calls in this test"); } },
            "./server/engine/researchArchive": {
                async saveCompletedResearch(game, directory) {
                    count.saves++;
                    if (failArchive) throw Error("Simulated disk failure");
                    return archive.saveCompletedResearch(game, directory);
                }
            }
        }, temp);
        listener = app.listen(0, "127.0.0.1");
        await new Promise((resolve, reject) => {
            listener.once("listening", resolve);
            listener.once("error", reject);
        });
        const url = "http://127.0.0.1:" + listener.address().port;
        const directory = path.join(temp, "experiments", "auto-saved");
        const health = await (await fetch(url + "/api/health")).json();
        assert.equal(health.researchArchive, true);
        assert.equal(health.version, "1.0.7");

        async function post(route, body, stream) {
            const response = await fetch(url + route, {
                method: "POST", headers: {
                    "Content-Type": "application/json",
                    Accept: stream ? "application/x-ndjson" : "application/json"
                }, body: JSON.stringify(body)
            });
            assert.equal(response.status, 200);
            if (!stream) return response.json();
            const events = (await response.text()).trim().split("\n").map(line => JSON.parse(line));
            assert.ok(events.every(event => event.type === "narrative" || event.type === "complete"));
            assert.equal(events.at(-1).type, "complete");
            return events.at(-1).data;
        }

        async function play(mode, choice, stream) {
            let game = await post("/api/game/start", {mode, requestId: randomUUID()}, stream);
            let finalBody;
            for (let round = 1; round <= 7; round++) {
                assert.equal(game.round, round);
                finalBody = {sessionId: game.sessionId, round, choiceId: choice, requestId: randomUUID()};
                game = await post("/api/game/choose", finalBody, stream);
                if (round < 7) {
                    assert.equal(game.status, "playing");
                    assert.equal(game.researchArchive, undefined);
                }
            }
            assert.equal(game.status, "completed");
            assert.equal(game.finalReport.length, 7);
            assert.ok(game.finalReport.every(e => e.playerChoice.id === choice));
            return { game, finalBody };
        }

        const first = await play("C", "A", true);
        assert.equal(first.game.researchArchive.status, "saved");
        const firstPath = path.join(directory, first.game.researchArchive.filename);
        const original = await fs.readFile(firstPath, "utf8");
        const stored = JSON.parse(original);
        assert.equal(stored.sessionId, first.game.sessionId);
        assert.equal(stored.ending, first.game.ending);
        assert.deepEqual(stored.finalReport, first.game.finalReport);
        assert.deepEqual(stored.endingPerformance, first.game.endingPerformance);
        const replay = await post("/api/game/choose", first.finalBody, true);
        assert.deepEqual(replay, first.game);
        assert.equal(count.ending, 1);
        assert.equal(count.saves, 1);
        assert.equal(await fs.readFile(firstPath, "utf8"), original);

        const second = await play("B", "B", false);
        assert.equal(second.game.researchArchive.status, "saved");
        assert.notEqual(second.game.sessionId, first.game.sessionId);
        assert.equal((await fs.readdir(directory)).length, 2);
        const savedSecond = JSON.parse(await fs.readFile(path.join(directory, second.game.researchArchive.filename), "utf8"));
        assert.deepEqual(savedSecond.finalReport, second.game.finalReport);

        const map = new Map();
        const storage = {getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v)};
        const destinations = [first.game, second.game].map(game => browser.save(storage, game));
        for (const [index, expected] of [first.game, second.game].entries()) {
            const search = destinations[index].slice(destinations[index].indexOf("?"));
            const loaded = browser.load(storage, search);
            const exported = browser.exportReport(loaded, null, search);
            assert.equal(exported.data.sessionId, expected.sessionId);
            assert.deepEqual(exported.data.finalReport, expected.finalReport);
            assert.equal(exported.filename, expected.researchArchive.filename);
        }
        // Archive errors must not invalidate a successfully committed ending.
        failArchive = true;
        const failed = await play("A", "C", true);
        assert.equal(failed.game.researchArchive.status, "failed");
        assert.equal(failed.game.status, "completed");
        assert.equal((await fs.readdir(directory)).length, 2);
        assert.equal(count.ending, 3);
        assert.equal(count.saves, 3);
        assert.equal(await fs.readFile(firstPath, "utf8"), original);
        console.log("RESEARCH API INTEGRATION TESTS PASSED (3 sessions, JSON/NDJSON, replay, disk failure)");
    } finally {
        if (listener) await new Promise(resolve => listener.close(resolve));
        await fs.rm(temp, {recursive: true, force: true});
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
