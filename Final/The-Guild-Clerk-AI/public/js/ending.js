
// The Guild Clerk - AI Edition
// Ending & Surveillance Report Controller

const $ = id => document.getElementById(id);

let game = null;
let artwork = null;
let generating = false;


// ========================================
// 1. LOAD COMPLETED GAME
// ========================================

function loadGame() {
    return GuildResearchSession.load(sessionStorage, window.location.search);
}


// ========================================
// 2. RENDER FINAL NARRATIVE
// ========================================

function renderEnding() {

    const romanNumbers = [
    "I", "II", "III", "IV", "V",
    "VI", "VII", "VIII", "IX", "X"
];

$("ending-chapter").textContent =
    `Chapter ${romanNumbers[game.maxRounds] ||
    game.maxRounds + 1}`;

    const narrative = game.ending.replace(/\*\*/g, "");

    const title = narrative.match(
        /^Ending Title:\s*(.+)$/im
    );

    $("ending-title").textContent = title
        ? title[1].trim()
        : "The Final Report";

    $("ending-narrative").textContent = narrative
        .replace(/^Ending Title:.*$/im, "")
        .trim();

    $("completed-rounds").textContent =
        game.finalReport.length;

    $("record-count").textContent =
        game.finalReport.length;

    $("experiment-mode").textContent =
        game.experimentMode;

    $("session-id").textContent = game.sessionId.slice(0, 8);
    $("session-id").title = game.sessionId;
    $("research-archive-status").textContent =
        game.researchArchive?.status === "saved"
            ? "Server gameplay backup saved. Download to include available artwork metadata."
            : "Server backup not confirmed. Download your research data before leaving.";

    $("ending-content").hidden = false;
}


// ========================================
// 3. GENERATE SDXL ARTWORK
// ========================================

async function generateArtwork() {

    if (generating || artwork) return;

    generating = true;

    const button = $("generate-artwork");

    button.disabled = true;

    $("image-status").textContent =
        "The Illustrator is creating your chronicle...";

    try {

        const response = await fetch(
            "/api/illustrator",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    narrative: game.ending
                })
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(
                result.error || "Image generation failed."
            );
        }

        if (
            typeof result.imageUrl !== "string" ||
            !result.imageUrl.startsWith("/generated/")
        ) {
            throw new Error("Invalid artwork URL.");
        }

        artwork = result;

        sessionStorage.setItem(
            "guild-artwork-" + game.sessionId,
            JSON.stringify(artwork)
        );

        renderArtwork();

    } catch (error) {

        $("image-status").textContent =
            error.message;

        button.disabled = false;

        console.error(error);

    } finally {

        generating = false;

    }
}

function renderArtwork() {

    const image = $("ending-artwork");

    image.src = artwork.imageUrl;

    image.hidden = false;

    $("image-status").textContent =
        "Your chronicle has been completed.";

    $("generate-artwork").hidden = true;
}


// ========================================
// 4. BEHAVIORAL PROFILE
// ========================================

const traits = [
    ["loyalty", "Loyalty"],
    ["independence", "Independence"],
    ["privacyAwareness", "Privacy Awareness"],
    ["financialMotivation", "Financial Motivation"]
];

function renderProfile() {

    const container = $("behavioral-profile");

    container.replaceChildren();

    const lastEvent = game.finalReport.at(-1);

    const profile =
        lastEvent?.analysis?.behavioralProfile;

    if (!profile) {

        container.textContent =
            "Behavioral profile unavailable.";

        return;
    }

    traits.forEach(([key, label]) => {

        const value = profile[key];

        if (!Number.isFinite(value)) return;

        const row = document.createElement("div");

        row.className = "profile-row";

        const heading = document.createElement("div");

        heading.className = "profile-label";

        heading.textContent = `${label}: ${value}/100`;

        const track = document.createElement("div");

        track.className = "profile-track";

        const bar = document.createElement("div");

        bar.className = "profile-bar";

        bar.style.width =
            `${Math.max(0, Math.min(100, value))}%`;

        track.appendChild(bar);

        row.append(heading, track);

        container.appendChild(row);
    });
}


// ========================================
// 5. DECISION HISTORY
// ========================================

function addParagraph(container, label, value) {

    const paragraph = document.createElement("p");

    const heading = document.createElement("strong");

    heading.textContent = label + ": ";

    paragraph.append(
        heading,
        document.createTextNode(
            value || "Unavailable"
        )
    );

    container.appendChild(paragraph);
}

function renderHistory() {

    const container = $("decision-history");

    container.replaceChildren();

    game.finalReport.forEach(event => {

        const card = document.createElement("section");

        card.className = "decision-record";

        const title = document.createElement("h2");

        title.textContent = `Round ${event.round}`;

        card.appendChild(title);

        addParagraph(
            card,
            "NPC",
            event.npc?.npc?.name
        );

        addParagraph(
            card,
            "Your Decision",
            event.playerChoice?.text
        );

        addParagraph(
            card,
            "Overseer Observation",
            event.analysis?.observation
        );

        addParagraph(
            card,
            "Predicted Behavior",
            event.analysis?.prediction?.expectedBehavior
        );

        addParagraph(
            card,
            "Guild Assessment",
            event.analysis?.guildAssessment
        );

        addParagraph(
            card,
            "Generated Consequence",
            event.analysis?.consequence
        );

        const profile =
            event.analysis?.behavioralProfile;

        if (profile) {

            const scores = traits.map(
                ([key, label]) =>
                    `${label}: ${profile[key] ?? "N/A"}`
            ).join(" | ");

            addParagraph(
                card,
                "Behavioral Scores",
                scores
            );
        }

        container.appendChild(card);
    });
}


// ========================================
// 6. REVEAL SURVEILLANCE
// ========================================

function revealReport() {

    renderProfile();

    renderHistory();

    $("surveillance-report").hidden = false;

    $("reveal-report").hidden = true;
}


// ========================================
// 7. EXPORT RESEARCH DATA
// ========================================

function downloadReport() {

    let report;
    try {
        report = GuildResearchSession.exportReport(game, artwork, window.location.search);
    } catch (error) {
        $("ending-error").hidden = false;
        $("ending-error").textContent = error.message;
        return;
    }

    const blob = new Blob(
        [JSON.stringify(report.data, null, 2)],
        {
            type: "application/json"
        }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = report.filename;

    document.body.appendChild(link);

    link.click();
    $("research-export-status").textContent = "Download requested: " + report.filename;

    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}


// ========================================
// 8. INITIALIZE
// ========================================

function initialize() {

    try {

        game = loadGame();

        renderEnding();

        const savedArtwork = sessionStorage.getItem(
            "guild-artwork-" + game.sessionId
        );

        if (savedArtwork) {

            artwork = JSON.parse(savedArtwork);

            renderArtwork();
        }

        $("generate-artwork").addEventListener(
            "click",
            generateArtwork
        );

        $("reveal-report").addEventListener(
            "click",
            revealReport
        );

        $("download-report").addEventListener(
            "click",
            downloadReport
        );

    } catch (error) {

        $("ending-error").hidden = false;

        $("ending-error").textContent =
            error.message + " Return to the main menu.";

        const link = document.createElement("a");

        link.href = "index.html";

        link.textContent = "Return to Main Menu";

        $("ending-error").after(link);

        // Explicit recovery only, with the exact old session identified.
        const legacy = GuildResearchSession.legacySession(sessionStorage, window.location.search);
        if (legacy) {
            const recover = document.createElement("button");
            recover.type = "button";
            recover.className = "story-button";
            recover.textContent = "Recover saved session " + legacy.sessionId;
            recover.addEventListener("click", () => {
                try {
                    window.location.href = GuildResearchSession.recoverLegacy(
                        sessionStorage, window.location.search);
                } catch (recoveryError) {
                    $("ending-error").textContent = recoveryError.message;
                }
            });
            link.after(recover);
        }

        console.error(error);
    }
}

initialize();
