// Session-scoped browser snapshots. No implicit fallback to the old shared key.
const GuildResearchSession = (() => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    function validId(id) {
        if (typeof id !== "string" || !uuid.test(id)) {
            throw new Error("A valid completed session ID is required.");
        }
        return id;
    }
    function key(id) { return "guild-ending-" + validId(id); }
    function validate(data, id) {
        validId(id);
        if (!data || data.sessionId !== id ||
            data.status !== "completed" ||
            !["A", "B", "C"].includes(data.experimentMode) ||
            !Number.isInteger(data.maxRounds) ||
            data.round !== data.maxRounds ||
            !Array.isArray(data.finalReport) ||
            data.finalReport.length !== data.maxRounds ||
            !data.finalReport.every((event, index) => event.round === index + 1) ||
            typeof data.ending !== "string") {
            throw new Error("Completed research data does not match this session.");
        }
        return data;
    }
    function save(storage, data) {
        validate(data, data?.sessionId);
        storage.setItem(key(data.sessionId), JSON.stringify(data));
        return "ending.html?session=" + encodeURIComponent(data.sessionId);
    }
    function load(storage, search) {
        const id = new URLSearchParams(search).get("session");
        const raw = storage.getItem(key(id));
        if (!raw) throw new Error("No saved research data for this session in this tab.");
        return validate(JSON.parse(raw), id);
    }
    function exportReport(data, artwork, search, now = () => new Date().toISOString()) {
        const id = new URLSearchParams(search).get("session");
        validate(data, id);
        return {
            filename: "guild-mode-" + data.experimentMode + "-" + id + ".json",
            data: { ...data, artwork, exportedAt: now() }
        };
    }
    // Only offer explicit recovery of the old same-tab snapshot; never
    // substitute it for a requested, different session.
    function legacySession(storage, search) {
        if (new URLSearchParams(search).has("session")) return null;
        const raw = storage.getItem("guild-ending");
        if (!raw) return null;
        try {
            const data = JSON.parse(raw);
            return validate(data, data?.sessionId);
        } catch {
            return null;
        }
    }
    function recoverLegacy(storage, search) {
        const data = legacySession(storage, search);
        if (!data) throw new Error("No recoverable legacy session in this tab.");
        const existing = storage.getItem(key(data.sessionId));
        if (existing && existing !== JSON.stringify(data)) {
            throw new Error("A different snapshot already exists for this session.");
        }
        return save(storage, data);
    }
    return { save, load, exportReport, legacySession, recoverLegacy };
})();
if (typeof module !== "undefined" && module.exports) module.exports = GuildResearchSession;
