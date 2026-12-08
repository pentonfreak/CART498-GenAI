export const STORAGE_KEY = 'archive-state';

export const PAGE_PATHS = Object.freeze({
    1: 'index.html',
    2: 'page-02.html',
    3: 'page-03.html',
    4: 'page-04.html',
    5: 'page-05.html',
    6: 'page-06.html',
    7: 'page-07.html',
    8: 'page-08.html',
    9: 'page-09.html',
    10: 'page-10.html',
});

export const APPLICANTS = Object.freeze(['aldric', 'elara', 'raven']);

export const CHOICE_STATE_KEYS = Object.freeze({
    merchant: 'merchant',
    review: 'review',
    oracle: 'oracle',
    archive: 'archive',
    promotion: 'promotion',
    final: 'finalChoice',
});

export const VALID_CHOICES = Object.freeze({
    contract: ['sign', 'question'],
    merchant: ['share', 'limit', 'refuse'],
    review: ['accept', 'question', 'inspect'],
    oracle: ['standard', 'personalized', 'exploit'],
    archive: ['close', 'read', 'copy'],
    promotion: ['accept', 'reform', 'refuse'],
    finalChoice: ['maintain', 'reform', 'expose'],
});
