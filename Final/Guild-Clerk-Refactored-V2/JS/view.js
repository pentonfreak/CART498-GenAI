import { APPLICANTS, CHOICE_STATE_KEYS } from './config.js';
import { allApplicantsReviewed, canAccessPage, getEligibleApplicants, getEnding, isChapterComplete, isQuestResolved } from './rules.js';

function textFor(selector, value) {
    document.querySelectorAll(selector).forEach((element) => {
        element.textContent = value;
    });
}

export function showFinalOutcome(state) {
    if (!document.querySelector('[data-ending-output]')) {
        return;
    }
    const ending = getEnding(state);
    document.querySelectorAll('[data-ending]').forEach((element) => {
        element.hidden = element.dataset.ending !== ending;
    });
    document.querySelector('[data-ending-output]').hidden = false;
    document.querySelector('[data-epilogue]').hidden = false;
    const nextButton = document.querySelector('[data-next]');
    if (nextButton) {
        nextButton.disabled = true;
    }
}

export function refresh(state) {
    textFor('[data-hero]', state.hero);
    textFor('[data-role]', state.role);
    textFor('[data-gold]', String(state.gold));
    textFor('[data-signals]', String(state.signals.length));

    const currentPage = Number(document.body.dataset.page);
    const reviewedCount = APPLICANTS.filter((name) => state.applicants[name] !== '').length;
    const approvedCount = APPLICANTS.filter((name) => state.applicants[name] === 'approve').length;
    textFor('[data-reviewed-count]', `${reviewedCount} / ${APPLICANTS.length}`);
    textFor('[data-approved-count]', `${approvedCount} / ${APPLICANTS.length}`);

    document.querySelectorAll('.side-nav [data-chapter]').forEach((link) => {
        const page = Number(link.dataset.chapter);
        const available = canAccessPage(state, page);
        link.classList.toggle('locked', !available);
        link.setAttribute('aria-disabled', String(!available));
        if (page === currentPage) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    });

    document.querySelectorAll('[data-chapter-status]').forEach((status) => {
        const page = Number(status.dataset.chapterStatus);
        const completed = isChapterComplete(state, page);
        status.textContent = page === currentPage
            ? 'Current'
            : completed
                ? 'Filed'
                : canAccessPage(state, page)
                    ? 'Available'
                    : 'Locked';
    });

    let recordStatus;
    if (currentPage === 1) {
        recordStatus = state.badgeReceived ? 'Badge received' : 'Awaiting badge';
    } else if (currentPage === 2) {
        recordStatus = state.contract === '' ? 'Awaiting signature' : 'Contract filed';
    } else if (currentPage === 3) {
        recordStatus = `${reviewedCount} of ${APPLICANTS.length} applications reviewed`;
    } else if (currentPage === 4 && state.quest !== '') {
        recordStatus = `Quest assigned to ${state.quest[0].toUpperCase()}${state.quest.slice(1)}`;
    } else if (currentPage === 4 && approvedCount === 0) {
        recordStatus = 'No approved adventurers';
    } else if (currentPage === 5) {
        recordStatus = state.merchant === '' ? 'Merchant awaiting response' : 'Proposal recorded';
    } else if (currentPage === 6) {
        recordStatus = state.review === '' ? 'Review pending' : 'Review assessment filed';
    } else if (currentPage === 7) {
        recordStatus = state.oracle === '' ? 'Oracle awaiting orders' : 'Quest terms determined';
    } else if (currentPage === 8) {
        recordStatus = state.archive === '' ? 'Archive remains sealed' : 'Archive decision recorded';
    } else if (currentPage === 9) {
        recordStatus = state.promotion === '' ? 'Guildmaster awaiting answer' : "Guildmaster's offer resolved";
    } else if (currentPage === 10) {
        recordStatus = state.finalChoice === '' ? 'Final assessment awaiting decision' : 'Final decision filed';
    } else {
        recordStatus = `${approvedCount} eligible; assignment pending`;
    }
    textFor('[data-record-status]', recordStatus);

    const badgeButton = document.querySelector('[data-badge-choice]');
    if (badgeButton) {
        badgeButton.disabled = state.badgeReceived;
        badgeButton.classList.toggle('selected', state.badgeReceived);
        document.querySelector('[data-badge-outcome]').hidden = !state.badgeReceived;
        document.querySelector('[data-next]').disabled = !state.badgeReceived;
    }

    const contractButtons = document.querySelectorAll('[data-contract-choice]');
    if (contractButtons.length > 0) {
        contractButtons.forEach((button) => {
            const selected = state.contract === button.dataset.contractChoice;
            button.disabled = state.contract !== '';
            button.classList.toggle('selected', selected);
        });

        const outcome = document.querySelector('[data-contract-outcome]');
        outcome.hidden = state.contract === '';
        if (state.contract !== '') {
            outcome.querySelector('p').textContent = document.querySelector(
                `[data-contract-result="${state.contract}"]`,
            ).textContent.trim();
        }
        document.querySelector('[data-next]').disabled = state.contract === '';
    }

    const applicantSections = document.querySelectorAll('[data-applicant]');
    if (applicantSections.length > 0) {
        applicantSections.forEach((section) => {
            const name = section.dataset.applicant;
            const decision = state.applicants[name];
            const inspection = section.querySelector('[data-inspection]');
            const outcome = section.querySelector('[data-applicant-outcome]');

            inspection.hidden = !state.inspected[name];
            section.querySelectorAll('[data-applicant-action]').forEach((button) => {
                const [buttonApplicant, action] = button.dataset.applicantAction.split(':');
                const selected = buttonApplicant === name && decision === action;
                button.disabled = decision !== '';
                button.classList.toggle('selected', selected);
            });

            const status = section.querySelector('[data-applicant-status]');
            if (decision === 'approve') {
                status.textContent = 'Application approved';
            } else if (decision === 'reject') {
                status.textContent = 'Application rejected';
            } else if (state.inspected[name]) {
                status.textContent = 'Records inspected — decision pending';
            } else {
                status.textContent = 'Decision pending';
            }

            outcome.hidden = decision === '';
            if (decision !== '') {
                outcome.querySelector('p').textContent = section.querySelector(
                    `[data-applicant-result="${name}:${decision}"]`,
                ).textContent.trim();
            }
        });
        document.querySelector('[data-next]').disabled = !allApplicantsReviewed(state);
    }

    const questButtons = document.querySelectorAll('[data-quest-assignment]');
    if (questButtons.length > 0) {
        const eligible = getEligibleApplicants(state);
        questButtons.forEach((button) => {
            const name = button.dataset.questAssignment;
            button.disabled = !eligible.includes(name) || state.quest !== '';
            button.classList.toggle('selected', state.quest === name);
        });

        document.querySelector('[data-no-eligible]').hidden =
            eligible.length > 0 || state.quest !== '';
        const outcome = document.querySelector('[data-quest-outcome]');
        outcome.hidden = state.quest === '';
        if (state.quest !== '') {
            outcome.querySelector('p').textContent = document.querySelector(
                `[data-quest-result="${state.quest}"]`,
            ).textContent.trim();
        }
        const nextButton = document.querySelector('[data-next]');
        if (nextButton) {
            nextButton.disabled = !isQuestResolved(state);
        }
    }

    const choiceGroups = document.querySelectorAll('[data-choice-group]');
    choiceGroups.forEach((group) => {
        const groupName = group.dataset.choiceGroup;
        const stateKey = CHOICE_STATE_KEYS[groupName];
        const selected = state[stateKey];

        group.querySelectorAll('[data-choice]').forEach((button) => {
            const isSelected = button.dataset.choice === selected;
            button.disabled = selected !== '';
            button.classList.toggle('selected', isSelected);
        });

        const outcome = group.querySelector('[data-choice-outcome]');
        if (outcome) {
            outcome.hidden = selected === '';
            if (selected !== '') {
                const result = group.querySelector(`[data-choice-result="${selected}"]`);
                if (result) {
                    outcome.querySelector('p').textContent = result.textContent.trim();
                }
            }
        }
    });

    const next = document.querySelector('[data-next]');
    if (next && choiceGroups.length > 0) {
        const pageGroup = choiceGroups[0].dataset.choiceGroup;
        next.disabled = state[CHOICE_STATE_KEYS[pageGroup]] === '';
    }

    if (currentPage === 10 && state.finalChoice !== '') {
        showFinalOutcome(state);
    }
}
