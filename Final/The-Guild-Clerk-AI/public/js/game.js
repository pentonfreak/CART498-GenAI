
// The Guild Clerk - AI Edition
// Dynamic Gameplay Controller


// ========================================
// 1. GAME CONFIGURATION
// ========================================

const params = new URLSearchParams(
    window.location.search
);

const requestedMode = params.get("mode");

const mode = ["A", "B", "C"].includes(requestedMode)
    ? requestedMode
    : "C";

let game = null;
let busy = false;
let retryAction = null;

const AUTO_ILLUSTRATE = true;

// A short synchronization window; set to 0 for immediate text.
const SCENE_REVEAL_WAIT_MS = 8000;

let sceneRequestId = 0;

const sceneIllustrations = new Map();

const romanNumbers = [
    "I", "II", "III", "IV", "V",
    "VI", "VII", "VIII", "IX", "X"
];

const AUTO_GENERATE_PORTRAITS = true;

// Store in-flight promises as well as completed portraits.
const portraitCache = new Map();
const portraitIllustrations = new Map();


let typing = false;
let typingInterval = null;
let typingTarget = null;
let typingFinalText = "";
let currentPhase = "idle";


// ========================================
// 2. DOM ELEMENTS
// ========================================

const $ = id => document.getElementById(id);

const elements = {

    title: $("story-title"),
    location: $("story-location"),
    situation: $("story-situation"),

    npcName: $("npc-name"),
    npcRole: $("npc-role"),
    dialogue: $("npc-dialogue"),

    choices: $("choice-list"),

    loading: $("loading-message"),
    error: $("error-message"),

    retry: $("retry-button"),

    narrativePanel: $("narrative-panel"),
    npcPanel: $("npc-panel"),
    choicePanel: $("choice-panel"),

    chapter: $("chapter-number"),
    chapterIndex: $("chapter-index"),

    playerName: $("player-name"),
    playerRole: $("player-role"),
    playerGold: $("player-gold"),

    records: $("record-count"),
    roundStatus: $("round-status"),
    modeStatus: $("mode-status"),
    gameStatus: $("game-status"),
    serverStatus: $("server-status"),
    notice: $("guild-notice"),

    portrait: $("npc-portrait"),
    portraitStatus: $("npc-portrait-status"),
    continueButton: $("continue-button"),
    skipTypingButton: $("skip-typing-button")
};

function buildPortraitNarrative() {

    const location = elements.location.textContent || "";

    return `
        Character portrait of ${game.npc.name}, ${game.npc.role}.
        Personality: ${game.npc.personality || "Unknown"}.
        Setting: ${location}.
        Create a waist-up medieval fantasy storybook portrait.
        Focus on facial expression, costume, and mood.
        Single character only.
    `.trim();
}


async function generatePortrait() {

    const sessionId = game.sessionId;
    const round = game.round;
    const key = sessionId + "::" +
        game.npc.name.trim().toLowerCase() + "::" +
        String(game.npc.role || "").trim().toLowerCase();

    const isCurrentNPC = () =>
        game &&
        game.status === "playing" &&
        game.sessionId === sessionId &&
        game.round === round;

    elements.portrait.hidden = true;
    elements.portrait.removeAttribute("src");

    if (!AUTO_GENERATE_PORTRAITS) {
        elements.portraitStatus.textContent =
            "Portrait generation disabled.";
        return;
    }

    const cached = portraitCache.has(key);
    elements.portraitStatus.textContent =
        "The Illustrator is sketching this character...";

    let pending = portraitCache.get(key);

    if (!pending) {
        const narrative = buildPortraitNarrative();

        pending = (async () => {
            const result = await requestAPI(
                "/api/illustrator",
                { narrative }
            );

            if (
                typeof result.imageUrl !== "string" ||
                !result.imageUrl.startsWith("/generated/")
            ) {
                throw new Error("Invalid portrait URL.");
            }

            const preview = new Image();
            preview.src = result.imageUrl;
            await preview.decode();
            return result;
        })();

        portraitCache.set(key, pending);
    }

    try {
        const result = await pending;

        if (!isCurrentNPC()) return;

        elements.portrait.src = result.imageUrl;
        elements.portrait.hidden = false;
        elements.portraitStatus.textContent = cached
            ? "Portrait loaded from archive."
            : "Character portrait generated.";

        portraitIllustrations.set(round, {
            round,
            npcName: game.npc.name,
            reused: cached,
            ...result
        });

    } catch (error) {

        if (portraitCache.get(key) === pending) {
            portraitCache.delete(key);
        }

        if (!isCurrentNPC()) return;

        elements.portrait.hidden = true;
        elements.portraitStatus.textContent =
            "Portrait unavailable. You may continue.";

        console.error(error);
    }
}



let typingComplete = null;

function stopTyping(forceComplete = false) {

    clearInterval(typingInterval);
    typingInterval = null;

    if (forceComplete && typingTarget) {
        typingTarget.textContent = typingFinalText;
    }

    typing = false;

    elements.skipTypingButton.hidden = true;

    const complete = typingComplete;
    typingComplete = null;

    if (forceComplete && complete) {
        complete();
    }
}


function typeText(element, text, speed = 12) {

    stopTyping(false);

    typing = true;
    typingTarget = element;
    typingFinalText = text;

    element.textContent = "";

    elements.continueButton.hidden = true;
    elements.skipTypingButton.hidden = false;

    typingComplete = () => {
        elements.continueButton.hidden = false;
    };

    if (
        !text ||
        window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches
    ) {
        stopTyping(true);
        return;
    }

    let index = 0;

    typingInterval = setInterval(() => {

        index += 2;

        element.textContent = text.slice(0, index);

        if (index >= text.length) {
            stopTyping(true);
        }

    }, speed);
}




let conflictText = "";

function resetVNFlow() {

    stopTyping(false);

    currentPhase = "narrative";

    elements.npcPanel.hidden = true;
    elements.choicePanel.hidden = true;

    elements.continueButton.hidden = true;
    elements.skipTypingButton.hidden = true;

    elements.portrait.hidden = true;
    elements.portrait.removeAttribute("src");
}


// Wait briefly for the scene, but never let artwork block gameplay.
async function waitForScene(pending, maxWait) {
    if (!pending || maxWait <= 0) return;

    let timer;
    try {
        await Promise.race([
            pending,
            new Promise(resolve => {
                timer = setTimeout(resolve, maxWait);
            })
        ]);
    } finally {
        clearTimeout(timer);
    }
}

async function renderNarrativeVN() {

    resetVNFlow();
    renderNarrative();

    const situationText = elements.situation.textContent;
    conflictText = $("story-conflict").textContent;
    $("story-conflict").hidden = true;

    // Prioritize the scene on low-credit accounts.
    // Prefetch portraits after the scene settles, without blocking reading.
    elements.narrativePanel.hidden = true;

    const sessionId = game.sessionId;
    const round = game.round;
    const sceneReady = renderSceneArtwork();

    elements.portraitStatus.textContent = AUTO_GENERATE_PORTRAITS
        ? "Portrait queued after the scene illustration..."
        : "Portrait generation disabled.";

    const portraitKey = sessionId + "::" +
        game.npc.name.trim().toLowerCase() + "::" +
        String(game.npc.role || "").trim().toLowerCase();

    if (portraitCache.has(portraitKey)) {
        void generatePortrait();
    } else if (AUTO_GENERATE_PORTRAITS) {
        void Promise.resolve(sceneReady).then(() => {
            if (
                game && game.status === "playing" &&
                game.sessionId === sessionId && game.round === round
            ) {
                return generatePortrait();
            }
        }).catch(error => console.error(error));
    }

    if (AUTO_ILLUSTRATE && SCENE_REVEAL_WAIT_MS > 0) {
        setLoading(true, "Preparing your chapter and illustration...");
        await waitForScene(sceneReady, SCENE_REVEAL_WAIT_MS);
    }

    elements.narrativePanel.hidden = false;
    typeText(elements.situation, situationText);
}


function renderConflictVN() {

    currentPhase = "conflict";

    $("story-conflict").hidden = false;

    typeText(
        $("story-conflict"),
        conflictText
    );
}


function renderDialogueVN() {

    currentPhase = "dialogue";

    elements.npcPanel.hidden = false;

    elements.npcName.textContent = game.npc.name;
    elements.npcRole.textContent = game.npc.role;

    // Portrait is prepared after the scene or reused from the cache.

    typeText(
        elements.dialogue,
        game.dialogue
    );

    elements.npcPanel.scrollIntoView({
        block: "nearest"
    });
}



// ========================================
// 3. API COMMUNICATION
// ========================================

async function requestAPI(endpoint, data) {

    const response = await fetch(endpoint, {

        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify(data)

    });

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error(
            "The Guild server returned an invalid response (HTTP " +
            response.status + "). Use the Node.js server, not Go Live."
        );
    }

    if (!response.ok || !result?.success) {

        throw new Error(
            result.error || "The Guild server failed."
        );

    }

    return result;
}


// ========================================
// 4. LOADING AND ERROR STATES
// ========================================


function setLoading(active, message = "") {

    busy = active;

    elements.loading.hidden = !active;
    elements.loading.textContent = message;

    elements.gameStatus.textContent =
        active ? "Processing" : "Active";

    elements.choices.querySelectorAll("button").forEach(button => {
        button.disabled = active;
    });

    if (active) {
        const reduceMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

        elements.loading.scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "end"
        });
    }
}


function clearError() {

    elements.error.hidden = true;
    elements.retry.hidden = true;
    retryAction = null;
}

function showError(error, action) {

    elements.error.hidden = false;

    elements.error.textContent = error.message;

    elements.gameStatus.textContent = "Interrupted";

    retryAction = action;
    elements.retry.hidden = !action;

    (action ? elements.retry : elements.error).scrollIntoView({
        block: "nearest"
    });

    console.error(error);
}

elements.retry.addEventListener("click", () => {

    if (!busy && retryAction) {
        retryAction();
    }

});


// ========================================
// 5. CHAPTER INDEX
// ========================================

function renderChapters() {

    elements.chapterIndex.replaceChildren();

    for (
        let i = 1;
        i <= game.maxRounds;
        i++
    ) {

        const chapter = document.createElement("div");

        chapter.className = "chapter";

        const number = document.createElement("span");

        number.textContent = romanNumbers[i - 1] || i;

        const label = document.createElement("small");

        if (i < game.round) {

            label.textContent = "Completed";

        } else if (i === game.round) {

            label.textContent = "Current Assignment";

            chapter.setAttribute(
                "aria-current",
                "page"
            );

        } else {

            label.textContent = "Locked";

            chapter.setAttribute(
                "aria-disabled",
                "true"
            );
        }

        chapter.append(number, label);

        elements.chapterIndex.appendChild(chapter);
    }

    const finalChapter = document.createElement("div");

    finalChapter.className = "chapter";

    finalChapter.textContent =
    `${romanNumbers[game.maxRounds] ||
    game.maxRounds + 1} — The Final Report`;

    elements.chapterIndex.appendChild(finalChapter);
}


// ========================================
// 6. RENDER AI NARRATIVE
// ========================================


function renderNarrative() {

    const narrative = game.situation;

    const cleaned = narrative.replace(/\*\*/g, "");

    const title = cleaned.match(
        /^Title:\s*(.+)$/im
    );

    const location = cleaned.match(
        /^Location:\s*(.+)$/im
    );

    elements.title.textContent = title
        ? title[1].trim()
        : "Guild Assignment";

    elements.location.textContent = location
        ? location[1].trim()
        : "";

    const story = cleaned
        .replace(/^Title:.*$/im, "")
        .replace(/^Location:.*$/im, "")
        .trim();

    // Separate Situation and Conflict

    const conflictMatch = story.match(
        /(?:^|\n)\s*Conflict:\s*/i
    );

    let situation = story;
    let conflict = "";

    if (conflictMatch) {

        situation = story.slice(
            0,
            conflictMatch.index
        );

        conflict = story.slice(
            conflictMatch.index +
            conflictMatch[0].length
        );
    }

    elements.situation.textContent = situation
        .replace(/^Situation:\s*/i, "")
        .trim();

    $("story-conflict").textContent =
        conflict.trim();

    $("story-conflict").hidden =
        !conflict.trim();

    elements.narrativePanel.hidden = false;
}


// ========================================
// SCENE ILLUSTRATION
// ========================================

function renderSceneArtwork() {

    // Invalidate previous image requests

    sceneRequestId++;

    const image = $("scene-image");
    const button = $("generate-scene-image");

    image.hidden = true;
    image.removeAttribute("src");

    button.hidden = false;
    button.disabled = false;

    $("scene-image-status").textContent =
        "The Chronicle awaits illustration.";

    button.textContent = "Generate Illustration";

    if (AUTO_ILLUSTRATE) {
        return generateSceneArtwork();
    }

    return Promise.resolve();
}


async function generateSceneArtwork() {

    const button = $("generate-scene-image");

    if (
        !game ||
        game.status !== "playing" ||
        button.disabled
    ) {
        return;
    }

    const sessionId = game.sessionId;
    const round = game.round;
    const requestId = ++sceneRequestId;

    const narrative = game.situation;

    // Prevent old images appearing in new rounds

    const isCurrentScene = () =>

        requestId === sceneRequestId &&
        game.sessionId === sessionId &&
        game.round === round &&
        game.status === "playing";

    button.disabled = true;

    $("scene-image-status").textContent =
        "The Illustrator is painting this scene...";

    try {

        const result = await requestAPI(
            "/api/illustrator",
            { narrative }
        );

        if (!isCurrentScene()) return;

        if (
            typeof result.imageUrl !== "string" ||
            !result.imageUrl.startsWith("/generated/")
        ) {
            throw new Error("Invalid illustration URL.");
        }

        // Verify that the image can be loaded

        const preview = new Image();

        preview.src = result.imageUrl;

        await preview.decode();

        if (!isCurrentScene()) return;

        const image = $("scene-image");

        image.src = result.imageUrl;
        image.hidden = false;

        sceneIllustrations.set(round, {
            round,
            ...result
        });

        $("scene-image-status").textContent =
            "Guild Chronicle — AI-generated illustration";

        button.hidden = true;

    } catch (error) {

        if (!isCurrentScene()) return;

        $("scene-image-status").textContent =
            "Illustration unavailable. You may continue.";

        button.textContent = "Retry Illustration";

        console.error(error);

    } finally {

        if (isCurrentScene()) {

            button.disabled = false;

        }
    }
}



// ========================================
// 7. RENDER NPC AND PLAYER CHOICES
// ========================================

function renderNPC() {

    elements.npcName.textContent = game.npc.name;

    elements.npcRole.textContent = game.npc.role;

    elements.dialogue.textContent = game.dialogue;

    elements.npcPanel.hidden = false;
}

function renderChoices() {

    elements.choices.replaceChildren();

    game.choices.forEach(choice => {

        const button = document.createElement("button");

        button.className = "story-button";

        button.type = "button";

        button.textContent =
            `${choice.id}. ${choice.text}`;

        button.addEventListener("click", () => {

            submitChoice(choice.id);

        });

        elements.choices.appendChild(button);

    });

    elements.choicePanel.hidden = false;
}


// ========================================
// 8. UPDATE INTERFACE
// ========================================

async function renderGame() {

    elements.playerName.textContent = game.player.name;

    elements.playerRole.textContent = game.player.role;

    elements.playerGold.textContent = game.player.gold;

    elements.records.textContent = game.round - 1;

    elements.chapter.textContent =
        `Chapter ${romanNumbers[game.round - 1]}`;

    elements.roundStatus.textContent =
        `${game.round} / ${game.maxRounds}`;

    elements.modeStatus.textContent =
        game.experimentMode;

    elements.serverStatus.textContent = "Guild Online";

    elements.notice.textContent =
        "Your current assignment requires a decision.";

    renderChapters();

    await renderNarrativeVN();

    $("story-content").scrollTop = 0;
}


// ========================================
// 9. START A NEW GAME
// ========================================

async function startGame() {

    if (busy) return;

    clearError();

    setLoading(
        true,
        "The Guild is preparing your first assignment..."
    );

    try {

        game = await requestAPI(
            "/api/game/start",
            { mode }
        );

        await renderGame();

        setLoading(false);

    } catch (error) {

        setLoading(false);

        showError(error, startGame);
    }
}


// ========================================
// 10. PROCESS PLAYER DECISION
// ========================================

async function submitChoice(choiceId) {

    if (busy || !game) return;

    clearError();

    setLoading(
        true,
        "Your decision is being processed by the Guild...\n" +
        (game.round === game.maxRounds
            ? "Preparing your final report."
            : "Preparing your next chapter.")
    );

    try {

        game = await requestAPI(
            "/api/game/choose",
            {
                sessionId: game.sessionId,
                choiceId,
                round: game.round
            }
        );

        if (game.status === "completed") {

            openEnding();

            return;
        }

        await renderGame();

        setLoading(false);

    } catch (error) {

        setLoading(false);

        showError(
            error,
            () => submitChoice(choiceId)
        );
    }
}


// ========================================
// 11. TRANSITION TO ENDING
// ========================================

function openEnding() {

    try {

        sessionStorage.setItem(
    "guild-ending",
    JSON.stringify({
        ...game,

        sceneIllustrations: Array.from(
            sceneIllustrations.values()
        ),

        portraitIllustrations: Array.from(
            portraitIllustrations.values()
        )
    })
);

        window.location.href = "ending.html";

    } catch (error) {

        setLoading(false);

        elements.choicePanel.hidden = true;

        showError(error, openEnding);
    }
}


// ========================================
// 12. INITIALIZE
// ========================================

elements.modeStatus.textContent = mode;

$("generate-scene-image").addEventListener(
    "click",
    generateSceneArtwork
);


elements.skipTypingButton.addEventListener(
    "click",
    () => {

        if (typing) {
            stopTyping(true);
        }

    }
);


elements.continueButton.addEventListener(
    "click",
    () => {

        if (busy || typing || !game) return;

        elements.continueButton.hidden = true;

        if (currentPhase === "narrative") {

            if (conflictText.trim()) {

                renderConflictVN();

            } else {

                renderDialogueVN();

            }

        } else if (currentPhase === "conflict") {

            renderDialogueVN();

        } else if (currentPhase === "dialogue") {

            currentPhase = "choices";

            renderChoices();

            elements.choicePanel.scrollIntoView({
                block: "nearest"
            });
        }

    }
);


startGame();
