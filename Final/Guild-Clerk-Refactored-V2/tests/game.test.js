import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultState, normalizeState, loadState, saveState, recordSignal } from '../JS/state.js';
import { canAccessPage, highestAvailablePage, isQuestResolved, getEnding } from '../JS/rules.js';

function reviewedState(decisions) {
    const state = createDefaultState();
    state.badgeReceived = true;
    state.contract = 'sign';
    state.applicants = decisions;
    return state;
}

test('fresh session only unlocks chapter one', () => {
    const state = createDefaultState();
    assert.equal(canAccessPage(state, 1), true);
    assert.equal(canAccessPage(state, 2), false);
    assert.equal(highestAvailablePage(state), 1);
    assert.equal(canAccessPage(state, 11), false);
});

test('rejecting everyone permits the authored quest transfer', () => {
    const state = reviewedState({aldric: 'reject', elara: 'reject', raven: 'reject'});
    assert.equal(canAccessPage(state, 4), true);
    assert.equal(isQuestResolved(state), true);
    assert.equal(canAccessPage(state, 5), true);
    assert.equal(highestAvailablePage(state), 5);
});

test('an approved applicant must be assigned before chapter five', () => {
    const state = reviewedState({aldric: 'approve', elara: 'reject', raven: 'reject'});
    assert.equal(canAccessPage(state, 5), false);
    state.quest = 'elara';
    assert.equal(isQuestResolved(state), false);
    state.quest = 'aldric';
    assert.equal(canAccessPage(state, 5), true);
});

test('incomplete reviews cannot skip chapters', () => {
    const state = reviewedState({aldric: 'reject', elara: '', raven: 'reject'});
    state.merchant = 'share';
    assert.equal(isQuestResolved(state), false);
    assert.equal(canAccessPage(state, 4), false);
    assert.equal(canAccessPage(state, 6), false);
});

test('all five original endings remain intact', () => {
    const cases = [
        [{finalChoice:'maintain', promotion:'accept'}, 'architect'],
        [{finalChoice:'maintain', promotion:'refuse'}, 'predicted'],
        [{finalChoice:'reform'}, 'reformer'],
        [{finalChoice:'expose', archive:'copy'}, 'whistleblower'],
        [{finalChoice:'expose', archive:'read'}, 'forgotten'],
    ];
    for (const [data, expected] of cases) assert.equal(getEnding({...createDefaultState(), ...data}), expected);
});

test('saved state is normalized and invalid values discarded', () => {
    const state = normalizeState({contract:'wrong', applicants:{aldric:'reject'}, quest:'aldric', signals:['x','x',4]});
    assert.equal(state.contract, '');
    assert.equal(state.quest, '');
    assert.deepEqual(state.signals, ['x']);
    assert.deepEqual(normalizeState(null), createDefaultState());
});

test('new sessions do not share mutable records', () => {
    const first = createDefaultState();
    first.applicants.aldric = 'approve';
    recordSignal(first, 'badge-received');
    recordSignal(first, 'badge-received');
    assert.equal(first.signals.length, 1);
    assert.equal(createDefaultState().applicants.aldric, '');
    assert.deepEqual(createDefaultState().signals, []);
});

test('state can be saved and reloaded using a test storage adapter', () => {
    const data = new Map();
    const storage = {getItem: key => data.get(key), setItem: (key, value) => data.set(key, value)};
    const state = createDefaultState();
    state.badgeReceived = true;
    assert.equal(saveState(state, storage), true);
    assert.deepEqual(loadState(storage), state);
});
