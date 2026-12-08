import { APPLICANTS, STORAGE_KEY, VALID_CHOICES } from './config.js';

/** Every new session owns its own nested state. */
export function createDefaultState() {
    return {
        hero: 'Clerk 071',
        role: 'Junior Clerk',
        gold: 150,
        badgeReceived: false,
        contract: '',
        applicants: Object.fromEntries(APPLICANTS.map(name => [name, ''])),
        inspected: Object.fromEntries(APPLICANTS.map(name => [name, false])),
        quest: '',
        merchant: '',
        review: '',
        oracle: '',
        archive: '',
        promotion: '',
        finalChoice: '',
        endingShown: false, // Retained for compatibility with existing saved records.
        signals: [],
    };
}

export function normalizeState(saved) {
    const state = createDefaultState();
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return state;

    state.badgeReceived = saved.badgeReceived === true;
    for (const [key, allowed] of Object.entries(VALID_CHOICES)) {
        state[key] = allowed.includes(saved[key]) ? saved[key] : '';
    }
    for (const name of APPLICANTS) {
        const decision = saved.applicants?.[name];
        state.applicants[name] = ['approve', 'reject'].includes(decision) ? decision : '';
        state.inspected[name] = saved.inspected?.[name] === true;
    }
    state.quest = APPLICANTS.includes(saved.quest) && state.applicants[saved.quest] === 'approve'
        ? saved.quest : '';
    state.endingShown = saved.endingShown === true;
    state.signals = Array.isArray(saved.signals)
        ? [...new Set(saved.signals.filter(signal => typeof signal === 'string'))] : [];
    return state;
}

export function loadState(storage) {
    try {
        const target = storage ?? globalThis.sessionStorage;
        return normalizeState(JSON.parse(target.getItem(STORAGE_KEY) || '{}'));
    } catch (error) {
        console.warn('Could not read the Guild record from session storage.', error);
        return createDefaultState();
    }
}

export function saveState(state, storage) {
    try {
        const target = storage ?? globalThis.sessionStorage;
        target.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
    } catch (error) {
        console.error('Could not save the Guild record to session storage.', error);
        return false;
    }
}

export function recordSignal(state, signal) {
    if (typeof signal === 'string' && !state.signals.includes(signal)) {
        state.signals.push(signal);
    }
}
