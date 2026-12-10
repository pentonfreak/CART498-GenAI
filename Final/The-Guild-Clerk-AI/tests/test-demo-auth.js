const assert = require("node:assert/strict");
const { createDemoAuth } = require("../server/middleware/demoAuth");

function invoke(env, method, path, authorization) {
    const result = { next: false, status: 200, headers: {} };
    const req = { method, path, headers: authorization ? { authorization } : {} };
    const res = {
        set(name, value) { result.headers[name.toLowerCase()] = value; return this; },
        status(code) { result.status = code; return this; },
        send(body) { result.body = body; return this; }
    };
    createDemoAuth(env)(req, res, () => { result.next = true; });
    return result;
}

const env = { RENDER: "true", DEMO_USERNAME: "test-user", DEMO_PASSWORD: "test-only:secret" };
const basic = value => "Basic " + Buffer.from(value).toString("base64");
const valid = basic("test-user:test-only:secret");
const routes = ["/", "/game.html", "/generated/example.png", "/api/game/start",
    "/api/game/choose", "/api/narrator", "/api/npc", "/api/overseer", "/api/illustrator"];
for (const route of routes) {
    const method = route.startsWith("/api/") ? "POST" : "GET";
    const denied = invoke(env, method, route);
    assert.equal(denied.status, 401);
    assert.equal(denied.next, false);
    assert.match(denied.headers["www-authenticate"], /^Basic /);
    assert.equal(denied.headers["cache-control"], "no-store");
    assert.equal(invoke(env, method, route, basic("test-user:wrong")).status, 401);
    assert.equal(invoke(env, method, route, valid).next, true);
    assert.equal(invoke({ RENDER: "true" }, method, route).status, 503);
}
assert.equal(invoke(env, "GET", "/api/health").next, true);
assert.equal(invoke(env, "HEAD", "/api/health").next, true);
assert.equal(invoke(env, "POST", "/api/health").status, 401);
assert.equal(invoke(env, "GET", "/api/health/extra").status, 401);
assert.equal(invoke(env, "GET", "/", "Bearer invalid").status, 401);
assert.equal(invoke(env, "GET", "/", "Basic !!!").status, 401);
assert.equal(invoke({}, "POST", "/api/game/start").next, true);
assert.equal(invoke({ DEMO_AUTH_REQUIRED: "true" }, "GET", "/").status, 503);
assert.equal(invoke({ DEMO_USERNAME: "test-user" }, "GET", "/").status, 503);
assert.equal(invoke({ ...env, DEMO_USERNAME: "bad:user" }, "GET", "/").status, 503);
console.log("DEMO ACCESS PROTECTION TESTS PASSED");
