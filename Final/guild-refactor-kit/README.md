# The Guild Clerk — Refactor Kit (CART 211)

This kit creates a separate copy of the static CART 211 project. It does not upload anything, modify GitHub, or install dependencies. Original artwork, story, chapter markup and authored endings are retained. It is a preparation step, not the AI Edition.

Reviewed commit: `89f21ad07070ea34302de3cb46ffe022512f12fc` in `pentonfreak/CART211`.
Source: https://github.com/pentonfreak/CART211/tree/89f21ad07070ea34302de3cb46ffe022512f12fc/FINAL%20-%20Main/Main

## How to apply (Windows / VS Code)

1. Download/extract this kit and download/clone the original GitHub repository at the reviewed commit. The input folder must contain `JS/script.js`, `CSS/style.css`, `Assets/` and `Pages/`.
2. Open PowerShell in the extracted kit folder. Run (replace the example source path with your actual path):

```powershell
py -3 refactor.py "C:\Users\YOUR_NAME\Downloads\CART211\FINAL - Main\Main" "$HOME\Desktop\Guild-Clerk-Refactored"
```

The destination must not already exist. The script checks the original JS against the reviewed Git blob SHA (also accepts Git's CRLF checkout). If it does not match, the script stops rather than attempting a potentially destructive edit. It checks all 10 script tags before copying.

3. Open the newly created folder in VS Code. With Node.js 22 and Python 3 installed, run:

```powershell
cd "$HOME\Desktop\Guild-Clerk-Refactored"
npm test
py -3 -m http.server 8000
```

4. Open http://localhost:8000/Pages/index.html. ES modules need an HTTP server; do not open the page by double-clicking the HTML. VS Code Live Server is another option.

## New architecture

```
Main/
  Assets/             # original images
  CSS/style.css       # original CSS, plus reduced-motion preference
  JS/
    config.js         # constants and allowed choices
    state.js          # default state, validation, sessionStorage, signals
    rules.js          # chapter access, quest resolution, authored endings
    view.js           # original DOM rendering extracted from script.js
    script.js         # initialization, events and navigation
  Pages/              # original ten pages, module script tags
  tests/game.test.js  # dependency-free unit tests
  package.json
  The_Guild_Clerk_Story.txt
  REFACTOR-README.md
```

## What changes

- The original Chapter IV dead end is fixed: when all three applicants are rejected, the existing transfer-to-another-branch narrative is treated as a resolved quest, so Chapter V can be opened.
- A valid approved applicant is still required for assignment if at least one applicant was approved.
- Chapter access checks all earlier chapters. An inconsistent saved record cannot skip unmet prerequisites.
- Invalid stored choices or quest assignments are normalized; each fresh state has independent nested objects and signal arrays.
- The five authored endings remain unchanged. The old `endingShown` property is retained for saved-record compatibility.
- The JS is split into ES modules. HTML story, styling and navigation markup remain essentially as authored. Only script tags and one CSS accessibility addition are made; a full template/CSS rearchitecture is deferred.

## Verification

Eight unit tests for the new state/rules modules passed in Node.js 22: fresh state, all-rejected branch, approved quest requirement, incomplete reviews, five original endings, invalid stored data, independent resets, save/reload. Transformation anchors and all ten HTML script tags were checked against the reviewed GitHub source. This kit has not been applied to a full local checkout or tested end-to-end in a real browser here.

Before publishing, run the following manual checks:

- [ ] Start fresh and progress through the normal path to Chapter X.
- [ ] Reject all three applicants, visit Chapter IV, confirm the transfer message and continue to Chapter V.
- [ ] Approve an applicant; confirm Chapter V remains locked until a valid quest is assigned.
- [ ] Reload, navigate backward, and reset at the end; confirm saved state behaves as expected.
- [ ] Try direct navigation to a locked chapter.
- [ ] Try keyboard navigation and mobile widths (360, 390, 768 px); inspect scrollable story text.
- [ ] Open the DevTools console and check for errors or missing assets.
- [ ] Check whether the public student ID in original HTML is required; remove from any new public AI Edition if unnecessary.

## Next: CART 498 (not implemented here)

Keep this source as the baseline and develop AI Edition in a separate repository or branch with instructor approval. Move all provider credentials to backend environment variables, not GitHub Pages/browser code. Make a single-page prototype with a bounded round loop, typed JSON responses, and state owned by the server. Use only fictional/in-game choices for profiling, with player notice and consent. Never treat the generated profile as a real psychological assessment. The refactor does not add API calls, AI models, authentication, or deployment configuration.
