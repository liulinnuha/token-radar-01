# Token Radar — summary

A ranked board of 198 pre-token protocols from a sealed DefiLlama snapshot (2026-11-14), each with an implied token value, the odds a token ever launches, an expected value, and a costed farm plan. 40 protocols are on the watchlist; 87 more are early radar beyond it; 416 protocols already trade and are set aside at their market caps.

## The board

Top 5 by implied value: 1. Sentora Curator (Risk Curators) $101.0M; 2. Steakhouse Financial (Risk Curators) $100.9M; 3. Gauntlet (Risk Curators) $74.2M; 4. Veda (Onchain Capital Allocator) $73.9M; 5. Bittensor dTAO (Dexs) $72.9M. Top 3 by expected value (implied value times odds): 1. Bittensor dTAO $30.2M at 41% odds; 2. Polymarket International $23.7M at 77% odds; 3. USDD $22.8M at 38% odds. The board is a value ranking, not a TVL table: 9 of its top 10 are in the TVL top 10 but only 4 sit in the same position — a Dexs protocol at $376M of TVL outranks a CDP protocol at $1.05B.

## The value model

Each category gets its own log-log curve, log market cap on log TVL, fitted on the 128 tokened protocols with a market cap above zero (log ratios winsorised at the 2nd and 98th percentiles, slope clamped to [0, 1], intercept refit), then shrunk toward the single global curve with weight w = n / (n + 10) on the category fit; a category with fewer than five tokened protocols takes the global curve whole. Implied value = exp(a + b x ln(TVL)). Global curve a = 6.4481, b = 0.5512, R2 0.237.

Held-out error (mean squared log error, lower better), leave-one-out / walk-forward 2024+ / walk-forward 2025+ / 5-fold CV over the 95 tokened protocols with a listing date and a 7-day change: this model 4.075 / 4.47 / 5.22 / 3.882; single global curve 3.937 / 4.251 / 5.118 / 3.837; flat 0.25x TVL 4.862 / 5.467 / 6.486 / 4.862; previous model (category medians + growth + age) 5.159 / 5.755 / 7.318 / 5.249. This model beats the flat multiple by x1.193 / x1.223 / x1.243 / x1.252. Two terms kept (size slope, shrinkage), three dropped (growth, age, chain count): each dropped term lost on every test. A placebo with market caps shuffled scores LOO 4.611, near the flat multiple, so the tests have teeth.

## Token odds and expected value

Odds blend two signals in log-odds: the age cohort rate and the category rate, category weight w = n / (n + 10) on the category deviation from the global peer rate 51%, both rates add-10 smoothed toward that global rate, clamped to 5–95%. Age cohorts: 0–6 months 29%, 6–12 months 40%, 1–2 years 40%, 2–3 years 54%, 3 years and over 78%. Category rates run from Lending 72% and Dexs 66% down to Risk Curators 21% and Onchain Capital Allocator 34%, and the gap survives inside every age cohort. Expected value is implied value times odds.

Held-out odds tests (Brier score / log-loss, lower better), age alone vs age + category: walk-forward 2024+ 0.3698 / 0.9687 vs 0.3607 / 0.9506; walk-forward 2025+ 0.2662 / 0.7259 vs 0.2614 / 0.7168; 5-fold CV 0.2183 / 0.6274 vs 0.2048 / 0.5967. The blend wins all six comparisons.

## Farm verdicts

Every row carries a six-step farm plan with its own cost and time, and a verdict from the low end of its value band: FARM if the break-even share is at most 1%, THIN at most 5%, SKIP above. Verdicts: 198 FARM. Net value at a 1% airdrop share runs $413 to $56,384 per hour across the board. The 1% share is an assumption, stated as one.

## Ledger and integrity

All 758 protocols in the snapshot are accounted for: 198 on the board + 144 excluded pre-token + 416 already trading. Watchlist covered 40/40; the page recomputes every row from its fitted curve with 0 mismatches; 1188 farm steps, all naming their protocol; 2 model terms kept and 3 dropped; odds blend wins 6/6 held-out tests.

Model radar-6-shrink10-odds. Implied values are this entry's own claims from the snapshot; they predict neither whether nor when a token launches.
