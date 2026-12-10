const { createHash, timingSafeEqual } = require("node:crypto");

function digest(value) {
    return createHash("sha256").update(value).digest();
}

// Protect the entire demo, including paid API routes and generated images.
// Render must fail closed if either credential is missing.
function createDemoAuth(env = process.env) {
    const username = env.DEMO_USERNAME || "";
    const password = env.DEMO_PASSWORD || "";
    const required = env.RENDER === "true" ||
        env.DEMO_AUTH_REQUIRED === "true" || !!username || !!password;
    const configured = !!username && !username.includes(":") && !!password;
    const expected = configured ? digest(Buffer.from(username + ":" + password, "utf8")) : null;

    return function demoAuth(req, res, next) {
        if (!required) return next();
        // The only public exception is the read-only health check.
        if ((req.method === "GET" || req.method === "HEAD") &&
            req.path === "/api/health") return next();

        res.set("Cache-Control", "no-store");
        if (!configured) {
            return res.status(503).send("Demo access is not configured.");
        }

        const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(req.headers.authorization || "");
        if (match && timingSafeEqual(digest(Buffer.from(match[1], "base64")), expected)) {
            return next();
        }

        res.set("WWW-Authenticate", 'Basic realm="The Guild Clerk Demo", charset="UTF-8"');
        return res.status(401).send("Demo authentication required.");
    };
}

module.exports = { createDemoAuth };
