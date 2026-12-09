const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../public/js/game.js"), "utf8");
const start = source.indexOf("async function readGameStream(");
const end = source.indexOf("async function requestGame(", start);
const readGameStream = new Function(source.slice(start, end) + "\nreturn readGameStream;")();
function response(text, split = 7) {
    const bytes = new TextEncoder().encode(text);
    return new Response(new ReadableStream({
        start(controller) {
            for (let i = 0; i < bytes.length; i += split) {
                controller.enqueue(bytes.slice(i, i + split));
            }
            controller.close();
        }
    }), { headers: { "content-type": "application/x-ndjson" } });
}
async function main() {
    const events = [];
    const narrative = { type: "narrative", data: { situation: "Café — Guild" } };
    const complete = { type: "complete", data: { success: true, round: 2 } };
    const lines = JSON.stringify(narrative) + "\n" + JSON.stringify(complete) + "\n";
    const result = await readGameStream(response(lines, 1), event => events.push(event));
    assert.equal(events[0].situation, "Café — Guild");
    assert.equal(result.round, 2);
    await assert.rejects(readGameStream(response(JSON.stringify(narrative) + "\n"), () => {}), /interrupted/);
    await assert.rejects(readGameStream(response(JSON.stringify({type:"error",data:{error:"NPC failed"}}) + "\n"), () => {}), /NPC failed/);
    const fallback = await readGameStream(new Response(JSON.stringify({success:true,round:1}), {
        headers: {"content-type":"application/json"}
    }), () => {});
    assert.equal(fallback.round, 1);
    console.log("NDJSON STREAM TESTS PASSED");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
