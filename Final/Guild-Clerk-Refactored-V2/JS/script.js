import { PAGE_PATHS, CHOICE_STATE_KEYS } from './config.js';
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

const page = Number(document.body.dataset.page);
if (!canAccessPage(page)) {
    window.location.replace(PAGE_PATHS[highestAvailablePage()]);
} else {
    refresh();
}

document.querySelectorAll('.side-nav [data-chapter]').forEach((link) => {
    link.addEventListener('click', (event) => {
        const targetPage = Number(link.dataset.chapter);
        if (!canAccessPage(targetPage)) {
            event.preventDefault();
            return;
        }
        event.preventDefault();
        goToPage(targetPage);
    });
});

const chapterMenuButton = document.querySelector('#mobile-menu');
const chapterNavigation = document.querySelector('#chapter-select');

if (chapterMenuButton && chapterNavigation) {
    function setChapterNavigationOpen(isOpen) {
        chapterNavigation.hidden = !isOpen;
        chapterMenuButton.setAttribute('aria-expanded', String(isOpen));
        chapterMenuButton.setAttribute(
            'aria-label',
            isOpen ? 'Close chapter navigation' : 'Open chapter navigation',
        );
    }

    chapterMenuButton.addEventListener('click', () => {
        setChapterNavigationOpen(chapterNavigation.hidden);
    });

    document.addEventListener('click', (event) => {
        if (
            !chapterNavigation.hidden
            && !chapterNavigation.contains(event.target)
            && !chapterMenuButton.contains(event.target)
        ) {
            setChapterNavigationOpen(false);
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !chapterNavigation.hidden) {
            setChapterNavigationOpen(false);
            chapterMenuButton.focus();
        }
    });
}

document.querySelector('[data-badge-choice]')?.addEventListener('click', () => {
    state.badgeReceived = true;
    recordSignal('badge-received');
    save();
});

document.querySelectorAll('[data-contract-choice]').forEach((button) => {
    button.addEventListener('click', () => {
        if (state.contract !== '') {
            return;
        }
        state.contract = button.dataset.contractChoice;
        recordSignal(`contract-${state.contract}`);
        save();
    });
});

document.querySelectorAll('[data-applicant-action]').forEach((button) => {
    button.addEventListener('click', () => {
        const [name, action] = button.dataset.applicantAction.split(':');
        if (state.applicants[name] !== '') {
            return;
        }

        if (action === 'inspect') {
            state.inspected[name] = true;
            recordSignal(`${name}-records-inspected`);
        } else {
            state.applicants[name] = action;
            recordSignal(`${name}-${action}`);
        }
        save();
    });
});

document.querySelectorAll('[data-quest-assignment]').forEach((button) => {
    button.addEventListener('click', () => {
        const name = button.dataset.questAssignment;
        if (state.applicants[name] !== 'approve' || state.quest !== '') {
            return;
        }
        state.quest = name;
        recordSignal(`quest-assigned-${name}`);
        save();
    });
});

document.querySelectorAll('[data-choice]').forEach((button) => {
    button.addEventListener('click', () => {
        const group = button.closest('[data-choice-group]');
        if (!group) {
            return;
        }
        const groupName = group.dataset.choiceGroup;
        const stateKey = CHOICE_STATE_KEYS[groupName];
        if (!stateKey || state[stateKey] !== '') {
            return;
        }
        state[stateKey] = button.dataset.choice;
        recordSignal(`${groupName}-${button.dataset.choice}`);
        save();
    });
});

document.querySelectorAll('[data-next]').forEach((button) => {
    button.addEventListener('click', () => {
        if (button.disabled) {
            return;
        }
        const targetPage = Object.keys(PAGE_PATHS).find(
            (number) => PAGE_PATHS[number] === button.dataset.next,
        );
        if (targetPage) {
            goToPage(Number(targetPage));
        }
    });
});

document.querySelectorAll('[data-previous]').forEach((button) => {
    button.addEventListener('click', () => {
        const targetPage = Object.keys(PAGE_PATHS).find(
            (number) => PAGE_PATHS[number] === button.dataset.previous,
        );
        if (targetPage) {
            goToPage(Number(targetPage));
        }
    });
});

document.querySelector('[data-reset]')?.addEventListener('click', () => {
    if (!confirm('Erase this Guild record and begin again?')) {
        return;
    }
    state = createDefaultState();
    save();
    window.location.href = PAGE_PATHS[1];
});
