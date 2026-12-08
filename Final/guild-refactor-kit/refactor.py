#!/usr/bin/env python3
"""Create a separate refactored copy of the reviewed CART 211 site; never edit the source."""
import argparse
import hashlib
from pathlib import Path
import shutil
import sys

KIT = Path(__file__).resolve().parent
EXPECTED_SCRIPT = '12df8f99e32667303350392ae117a80d07802d24'


def blob_sha(data):
    return hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f'Expected exactly one match: {old[:100]!r}')
    return source.replace(old, new, 1)


def transform_script(source):
    start = source.index('function textFor(')
    end = source.index('\nconst page = Number(document.body.dataset.page);')
    view = source[start:end]
    events = source[end:].lstrip()
    view = replace_once(view, 'function showFinalOutcome()', 'export function showFinalOutcome(state)')
    a = view.index("    let ending = 'forgotten';")
    b = view.index("    document.querySelectorAll('[data-ending]')", a)
    view = view[:a] + '    const ending = getEnding(state);\n' + view[b:]
    view = replace_once(view, 'function refresh()', 'export function refresh(state)')
    view = view.replace('canAccessPage(page)', 'canAccessPage(state, page)')
    view = view.replace('allApplicantsReviewed()', 'allApplicantsReviewed(state)')
    view = view.replace('showFinalOutcome()', 'showFinalOutcome(state)')
    a = view.index('        const completed = page === 1')
    b = view.index('        status.textContent = page === currentPage', a)
    view = view[:a] + '        const completed = isChapterComplete(state, page);\n' + view[b:]
    view = replace_once(view, "nextButton.disabled = state.quest === '';", 'nextButton.disabled = !isQuestResolved(state);')
    view = replace_once(view, "const eligible = APPLICANTS.filter((name) => state.applicants[name] === 'approve');", 'const eligible = getEligibleApplicants(state);')
    view = "import { APPLICANTS, CHOICE_STATE_KEYS } from './config.js';\nimport { allApplicantsReviewed, canAccessPage, getEligibleApplicants, getEnding, isChapterComplete, isQuestResolved } from './rules.js';\n\n" + view
    events = replace_once(events, "        if (groupName === 'final') {\n            showFinalOutcome();\n        }\n", '')
    a = events.index('    state = {\n        ...defaults,')
    b = events.index('    save();', a)
    events = events[:a] + '    state = createDefaultState();\n' + events[b:]
    prelude = '''import { PAGE_PATHS, CHOICE_STATE_KEYS } from './config.js';
import { createDefaultState, loadState, saveState, recordSignal as addSignal } from './state.js';
import { canAccessPage as canAccess, highestAvailablePage as highestPage } from './rules.js';
import { refresh as render } from './view.js';

let state = loadState();

const canAccessPage = page => canAccess(state, page);
const highestAvailablePage = () => highestPage(state);
const recordSignal = signal => addSignal(state, signal);
const refresh = () => render(state);

function save() {
    saveState(state);
    refresh();
}

function goToPage(page) {
    if (canAccessPage(page)) window.location.href = PAGE_PATHS[page];
}

'''
    return prelude + events, view.rstrip() + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Original FINAL - Main/Main directory')
    parser.add_argument('destination', type=Path, help='New, non-existing output directory')
    args = parser.parse_args()
    source, dest = args.source.resolve(), args.destination.resolve()
    if dest.exists() or dest == source or source in dest.parents:
        raise ValueError('Destination must be a NEW directory outside the original source.')
    original = (source / 'JS/script.js').read_bytes()
    normalized = original.replace(b'\r\n', b'\n')
    if EXPECTED_SCRIPT not in (blob_sha(original), blob_sha(normalized)):
        raise ValueError('Script differs from the reviewed commit. No files changed. Use the reviewed source version.')
    script, view = transform_script(normalized.decode('utf-8'))
    pages = [source / 'Pages/index.html', *(source / f'Pages/page-{n:02}.html' for n in range(2, 11))]
    transformed_pages = {p.name: replace_once(p.read_text(encoding='utf-8'), '<script src="../JS/script.js"></script>', '<script type="module" src="../JS/script.js"></script>') for p in pages}
    # All validation above happens before copying. The submitted site is never overwritten.
    shutil.copytree(source, dest)
    try:
        for file in (KIT / 'modules').glob('*.js'):
            shutil.copy2(file, dest / 'JS' / file.name)
        (dest / 'JS/script.js').write_text(script, encoding='utf-8')
        (dest / 'JS/view.js').write_text(view, encoding='utf-8')
        for name, html in transformed_pages.items():
            (dest / 'Pages' / name).write_text(html, encoding='utf-8')
        shutil.copytree(KIT / 'tests', dest / 'tests')
        shutil.copy2(KIT / 'package.json', dest / 'package.json')
        shutil.copy2(KIT / 'README.md', dest / 'REFACTOR-README.md')
        css = dest / 'CSS/style.css'
        text = css.read_text(encoding='utf-8')
        text += '\n/* Respect the operating system motion preference. */\n@media (prefers-reduced-motion: reduce) {\n    html { scroll-behavior: auto; }\n    .story-button { transition: none; }\n}\n'
        css.write_text(text, encoding='utf-8')
    except Exception:
        print(f'Output may be incomplete at {dest}; original source is unchanged.', file=sys.stderr)
        raise
    print(f'Refactored copy created: {dest}')
    print('Run: npm test; then: python -m http.server 8000')
    print('Open: http://localhost:8000/Pages/index.html')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(f'Refactor stopped: {error}')
