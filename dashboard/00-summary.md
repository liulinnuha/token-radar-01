# Token Radar — summary

A ranked board of 198 pre-token protocols from a sealed DefiLlama snapshot (2026-11-14), each with an implied token value, the odds a token ever launches, an expected value, a predictive range, its nearest priced peers, and a costed farm plan. 40 protocols are on the watchlist; 87 more are early radar beyond it; 416 protocols already trade and are set aside at their market caps.

## The board

Top 5 by implied value: 1. Sentora Curator (Risk Curators) $101.0M; 2. Steakhouse Financial (Risk Curators) $100.9M; 3. Gauntlet (Risk Curators) $74.2M; 4. Veda (Onchain Capital Allocator) $73.9M; 5. USDD (CDP) $59.5M. Top 3 by expected value (implied value times odds): 1. Polymarket International $23.3M at 76% odds; 2. USDD $22.2M at 37% odds; 3. Veda $21.7M at 29% odds. The board is a value ranking, not a TVL table: 9 of its top 10 are in the TVL top 10 but only 8 sit in the same position — BitFi Basis at $214.9M of TVL sits 8th on value, TVL rank 19.

## The value model

One global slope, log market cap on log TVL, fitted on the 128 tokened protocols with a market cap above zero (log ratios winsorised at the 2nd and 98th percentiles, slope clamped to [0, 1], intercept refit). Each category then gets its own intercept — the mean of log market cap minus slope times log TVL over its tokened protocols — shrunk toward the global intercept with weight w = n / (n + 10) on the category fit; a category with fewer than five tokened protocols takes the global intercept whole. Implied value = exp(a_c + b x ln(TVL)). Global intercept a = 6.4481, shared slope b = 0.5512, R2 0.237.

Held-out error (mean squared log error, lower better), leave-one-out / walk-forward 2024+ / walk-forward 2025+ / 5-fold CV over the 95 tokened protocols with a listing date and a 7-day change: this model 3.866 / 4.328 / 5.178 / 3.799; v7 model (SHRINK10 per-category log-log) 4.075 / 4.47 / 5.22 / 3.882; single global curve 3.937 / 4.251 / 5.118 / 3.837; flat 0.25x TVL 4.862 / 5.467 / 6.486 / 4.862; earlier model (category medians + growth + age) 5.159 / 5.755 / 7.318 / 5.249. This model beats the flat multiple by x1.258 / x1.263 / x1.253 / x1.28, and beats the v7 SHRINK10 model on all four tests. 2 terms kept (size slope, shrinkage), 3 dropped (growth, age, chain count): each dropped term lost on every test. A placebo with market caps shuffled scores LOO 4.578, near the flat multiple, so the tests have teeth. A shrink-k sweep found k = 20 and k = 40 and the global curve all beat the v7 k = 10 per-category slopes on all four tests, but they also re-order the board toward TVL; the shared slope keeps the category intercepts and the value ranking while beating the v7 model on all four tests, so it replaces it. Winsorising at 5/95 loses to 2/98 on all four tests and is dropped.

## Ranges, not points

Each row carries a P25–P75 and a P10–P90, fitted from the model's own leave-one-out log errors on the 95 tokened peers (q25 -0.972, q75 1.1317, q10 -2.2664, q90 2.1227): a P25–P75 of x0.378–x3.101 and a P10–P90 of x0.104–x8.354 around the point value. By construction 50% of the held-out peers fall inside the 50% band and 79% inside the 80% band. The honest check is walk-forward — ranges fitted on the training set's leave-one-out errors only, coverage measured on later-listed peers: 51% / 45% inside the 50% band (2024+ / 2025+, n=51/31) and 69% / 74% inside the 80% band. The 50% band is honest; the 80% band runs narrow out of time. Each row also shows its five nearest priced peers — tokened protocols in the same category, closest by TVL — with each peer's actual market cap beside what the curve predicts for it.

## Token odds and expected value

Odds blend three signals in log-odds: the age cohort rate, the category rate, and a growth term. Age and category blend with category weight w = n / (n + 10) on the category deviation from the global peer rate 51%, both rates add-10 smoothed toward that global rate. The growth term is the protocol's 7-day change, clamped to [-20%, +20%] and standardised (mean -0.0584, sd 0.1372), times a fitted coefficient of -0.2 — negative, so recent growth lowers the odds once age and category are accounted for; the coefficient was fitted on the training set's Brier score only, by grid search. The result is clamped to 5–95%. Age cohorts: 0–6 months 29%, 6–12 months 40%, 1–2 years 40%, 2–3 years 54%, 3 years and over 78%. Category rates run from Lending 72% and Dexs 66% down to Risk Curators 21% and Onchain Capital Allocator 34%, and the gap survives inside every age cohort. Expected value is implied value times odds.

Held-out odds tests (Brier score / log-loss, lower better), age alone vs age + category vs age + category + growth: walk-forward 2024+ 0.3698 / 0.9687 vs 0.3607 / 0.9506 vs 0.3471 / 0.9163; walk-forward 2025+ 0.2662 / 0.7259 vs 0.2614 / 0.7168 vs 0.2513 / 0.6955; 5-fold CV 0.2183 / 0.6274 vs 0.2048 / 0.5967 vs 0.204 / 0.5941. The blend wins all six comparisons against age alone, and the growth term wins all six against the blend — 12/12 held-out odds tests won.

## Farm verdicts

Every row carries a six-step farm plan with its own cost and time on each step, and a verdict from the farm's own economics: expected drop = odds x implied value x (deposit / TVL) x 7% airdrop share, on a 12-week plan of 0.02% of the protocol's TVL ($250–$10,000); fees are the plan's own step costs (four gas fees; the weekly checks are reads and cost nothing); FARM when the net after fees beats the T-bill return on the deposit and pays at least $25 an hour, MARGINAL when the net is positive, SKIP when it is not. Verdicts: 61 SKIP, 132 MARGINAL, 5 FARM. The FARM rows: Manta CeDeFi ($89 net, $36/h); Project X ($64 net, $26/h); XRPL DEX ($77 net, $31/h); Agni Finance ($67 net, $27/h); marginfi Lending ($64 net, $26/h). Net per hour runs $-11 to $36 across the board. The 7% airdrop share is an assumption, stated as one.

## Ledger and integrity

All 758 protocols in the snapshot are accounted for: 198 on the board + 144 excluded pre-token + 416 already trading. Watchlist covered 40/40; the page recomputes every row from its fitted curve with 0 mismatches; 1188 farm steps, all naming their protocol; 2 model terms kept and 3 dropped; odds blend wins 12/12 held-out tests; board total $2.32B of implied value.

Model radar-8-shareslope10-odds-growth. Implied values are this entry's own claims from the snapshot; they predict neither whether nor when a token launches.
