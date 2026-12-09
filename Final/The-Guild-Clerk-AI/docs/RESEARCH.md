# Research and performance notes

## Controlled narrative study

Pilot: 3 trials (one per mode). Main: 9 trials (three per mode).
The fixed first event is taken from experiments/session-01.json; the runner generates Round 2 only. Original results are retained in experiments/controlled-results/2026-12-08T17-17-55-584Z and experiments/controlled-results/2026-12-08T17-18-42-229Z. The controlled runner explicitly uses default NPC reasoning, regardless of the interactive environment setting.

The earlier qualitative coding of the nine main outputs was:

| Criterion | A | B | C |
|---|---:|---:|---:|
| Narrative continuity | 0/3 | 3/3 | 3/3 |
| Same NPC name and role | 0/3 | 1/3 | 3/3 |
| Incorporation of Overseer direction | 0/3 | 0/3 | 3/3 |

These are exploratory manual judgments on a small, single-scenario sample, not statistically validated scores. Mode C appeared more consistent in this sample, but the result does not establish superiority across all stories.

## Separate NPC reasoning benchmark

Results: experiments/reasoning-results/2026-12-09T05-04-50-923Z.
Two outputs per effort level, same frozen Round 2 narrative and NPC context (975 prompt tokens per request), same NPC model, sequential requests with rotating order. This is a performance experiment distinct from the original narrative study.

| Effort | Mean latency (ms) | Mean reasoning tokens | Mean cost (USD) |
|---|---:|---:|---:|
| default | 7602 | 1021 | 0.0137835 |
| low | 6222 | 611.5 | 0.0098775 |
| minimal | 2932.5 | 0 | 0.004815 |

Minimal reduced mean latency by 61.4% and reported NPC cost by 65.1% in this small benchmark. All six outputs parsed and retained the named NPC and moral dilemma. Qualitative review did not reveal clear degradation, but the sample cannot establish equivalence. The live gameplay recommendation is minimal; the controlled study remains default.

## Engineering validation

- Mode B live parallel decisions: 7.319, 6.017 and 7.356 seconds. Summing observed Overseer and round-generation durations yields a counterfactual sequential mean of 12.357 seconds versus an observed parallel mean of 6.897 seconds (approximately 44.2% estimated reduction). This is not a randomized before/after experiment.
- Progressive narrative: estimated first-content availability improved from a mean of 18.078 to 6.716 seconds in three corresponding chapters across separate live playtests (about 62.9%); inferred from server timing, not measured browser first paint.
- Mode C: first three corresponding decision times averaged 16.805 seconds before optimization and 10.855 seconds after optimization (35.4% observed reduction across different playtests). This is not a controlled causal comparison.
- Two complete optimized Mode C exports each report zero NPC reasoning tokens in all seven chapters. Their structured contexts match the recorded historical decisions, and the six feedback transitions in each session match previous Overseer outputs.

Percentages describe different measurements and must not be added together.

## Supplementary gameplay records

| Session prefix | Mode | Choices | Ending |
|---|---|---|---|
| 21b1fde3 | C baseline | A A B C A A A | The Clerk's Ledger |
| 018dc900 | B baseline | B A A C B B B | The Ledger's Last Entry |
| 76232b51 | C optimized | A A B A C A B | The Ledger's Shadow |
| 0b16a9de | C optimized | A A B A B B A | The Ledger Unchained |

All four completed exports contain seven valid choices, seven scene records, an ending and ending artwork metadata. The three old test-gameplay files duplicate 21b1fde3; count that session only once. Portrait records are 7, 7, 2 and 5 respectively. The images themselves are not embedded in JSON. These free gameplay paths have different decisions and are supplementary evidence, not independent controlled comparisons of modes.

## Release gate

The original seven offline suites passed on the user's Windows environment. The subsequent research integration and explicit legacy recovery passed a simulated harness, but have not yet been confirmed by native execution on the latest branch. Run npm test and verify eight suites before merging. No additional paid trial is required to validate the server archive path with mock agents; browser-based acceptance of the new archive remains unverified.

The server backup contains authoritative gameplay data, not all asynchronous illustrations. Browser downloads should still be retained. The archive path is local, private to the server filesystem and not a persistent database.
