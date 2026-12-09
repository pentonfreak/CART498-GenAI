// Request replay for streamed game operations. A disconnected browser can
// retry the same request ID without generating or committing a second turn.
function createGameRequestRegistry({
    now = Date.now,
    ttlMs = 10 * 60 * 1000,
    maxEntries = 256
} = {}) {
    const requests = new Map();

    function error(message, status) {
        return Object.assign(new Error(message), { status });
    }

    function notify(listener, data) {
        try { listener(data); } catch { /* transport is not game state */ }
    }

    function execute(id, fingerprint, run, listener) {
        for (const [key, entry] of requests) {
            if (entry.finishedAt !== null && now() - entry.finishedAt >= ttlMs) {
                requests.delete(key);
            }
        }

        let entry = requests.get(id);
        if (entry && entry.fingerprint !== fingerprint) {
            throw error("Request ID already used for a different operation.", 409);
        }
        if (!entry) {
            if (requests.size >= maxEntries) {
                throw error("Too many game requests. Please try again later.", 503);
            }
            entry = {
                fingerprint, narrative: null, listeners: new Set(),
                finishedAt: null, promise: null
            };
            requests.set(id, entry);
            const current = entry;
            entry.promise = Promise.resolve().then(() => run(data => {
                current.narrative = data;
                for (const fn of current.listeners) notify(fn, data);
            })).then(result => {
                current.finishedAt = now();
                return result;
            }, err => {
                // Failed transactions can be retried with the same ID.
                requests.delete(id);
                throw err;
            }).finally(() => current.listeners.clear());
        }

        if (entry.narrative !== null) notify(listener, entry.narrative);
        if (entry.finishedAt === null) entry.listeners.add(listener);

        return {
            promise: entry.promise,
            unsubscribe: () => entry.listeners.delete(listener)
        };
    }
    return { execute };
}

module.exports = { createGameRequestRegistry };
