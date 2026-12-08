import { APPLICANTS, PAGE_PATHS } from './config.js';

export function allApplicantsReviewed(state) {
    return APPLICANTS.every(name => ['approve', 'reject'].includes(state.applicants[name]));
}

export function getEligibleApplicants(state) {
    return APPLICANTS.filter(name => state.applicants[name] === 'approve');
}

/** The original story transfers a quest to another branch when all applicants are rejected. */
export function isQuestResolved(state) {
    if (!allApplicantsReviewed(state)) return false;
    const eligible = getEligibleApplicants(state);
    return eligible.length === 0 || eligible.includes(state.quest);
}

export function isChapterComplete(state, page) {
    switch (page) {
        case 1: return state.badgeReceived;
        case 2: return state.contract !== '';
        case 3: return allApplicantsReviewed(state);
        case 4: return isQuestResolved(state);
        case 5: return state.merchant !== '';
        case 6: return state.review !== '';
        case 7: return state.oracle !== '';
        case 8: return state.archive !== '';
        case 9: return state.promotion !== '';
        case 10: return state.finalChoice !== '';
        default: return false;
    }
}

export function canAccessPage(state, page) {
    if (!Number.isInteger(page) || !Object.hasOwn(PAGE_PATHS, page)) return false;
    for (let previous = 1; previous < page; previous += 1) {
        if (!isChapterComplete(state, previous)) return false;
    }
    return true;
}

export function highestAvailablePage(state) {
    for (let page = 10; page > 1; page -= 1) {
        if (canAccessPage(state, page)) return page;
    }
    return 1;
}

/** Preserve the authored CART 211 ending rules; no new narrative is invented. */
export function getEnding(state) {
    if (state.finalChoice === 'maintain') {
        return state.promotion === 'accept' ? 'architect' : 'predicted';
    }
    if (state.finalChoice === 'reform') return 'reformer';
    if (state.finalChoice === 'expose') {
        return state.archive === 'copy' ? 'whistleblower' : 'forgotten';
    }
    return 'forgotten';
}
