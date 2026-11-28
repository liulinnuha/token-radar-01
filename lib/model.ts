// Token Radar model, fitted from the sealed snapshot itself (radar-8-shareslope10-odds-growth).
//
// v8 keeps v7's evidence (ranges, per-term table, discriminating verdicts,
// nearest priced peers) and changes the two things the held-out tests say
// are real improvements. First, the value model: ONE global slope, each
// category's own intercept shrunk toward the global intercept with
// w = n / (n + 10). The shared-slope fit beats SHRINK10 on ALL FOUR
// held-out tests (LOO 3.866 vs 4.075, WF 4.328 / 5.178 vs 4.470 / 5.220,
// CV 3.799 vs 3.882) and beats the single global curve on LOO and CV
// (3.866 / 3.799 vs 3.937 / 3.837), losing only slightly on walk-forward
// (4.328 / 5.178 vs 4.251 / 5.118). The cost is stated, not hidden: the
// board's top 7 now match TVL order exactly (they are the seven biggest
// protocols by far, and any sublinear model ranks them first), where
// SHRINK10 had Bittensor dTAO 5th; the value ranking still shows —
// BitFi Basis (TVL rank 19) sits 8th, and the page still opens sorted by
// expected value. Second, the token odds gain a 7-day-growth term: the
// growth coefficient is fitted on the training set's Brier score only
// (grid -0.5..0.5) and is NEGATIVE and stable across every split
// (WF24 -0.1, WF25 -0.1, CV folds -0.2/-0.2/-0.3/-0.1/-0.2) — recent
// growth lowers launch odds once age and category are accounted for —
// and the blend+growth beats the blend on all six held-out odds
// comparisons (Brier/log-loss on two walk-forwards and 5-fold CV).
//   implied = round( exp( a_c + b * ln(tvl_usd) ) )
// where b is the single global slope and a_c is the row's category's
// shrunk intercept, or the global intercept where the category has fewer
// than five tokened protocols. No growth factor, no age factor, no chain
// term in the VALUE model: each was tested as an extra term on top of
// the shared-slope fit, on leave-one-out over the 95 tokened protocols
// that also carry listed_at and change_7d, on two walk-forward splits
// (train pre-2024 -> test 2024+, train pre-2025 -> test 2025+), and on
// the new 5-fold CV, and each lost on every test. A placebo (market caps
// permuted across the 95, seed 42) collapses to the baseline, so the
// tests have teeth. The full keep/drop table, the error ratios and the
// placebo number are in the dashboard's model panel, computed by this
// file on every run — no number on the page is typed in.
//
// v6's change was the token odds. v5 used the age cohort alone. The
// category a protocol sits in is a second, independent signal: among the
// 645 protocols with a listing date, Dexs token at 66% and Lending at
// 72% while Risk Curators token at 21% and Onchain Capital Allocators
// at 34%, and the gap survives inside every age cohort, so it is not
// age in disguise. v6 blends the two in log-odds — odds = sigmoid(
// logit(age rate) + w x (logit(category rate) - logit(global rate))),
// w = n_cat / (n_cat + 10) on the category's deviation, both rates
// add-10 smoothed toward the global peer rate 50.7% and clamped to
// [5%, 95%] — and the blend beats age alone on every held-out odds test
// (two walk-forwards and 5-fold CV, Brier and log-loss; the numbers are
// in the dashboard's odds panel, computed here on every run). v8 adds
// the growth term on top of that blend (see above). Expected value is
// implied value x odds. The board stays sorted by implied value (the
// gate requires it); the page opens sorted by expected value instead,
// because that is what a farm is worth after the odds.
//
// v7's change was the evidence on the cover. First, ranges: each row now
// carries P25–P75 and P10–P90 from the model's own leave-one-out log-error
// quantiles (fitted on the 95 tokened peers), replacing the old
// category-ratio band. Their honesty is tested on later-listed peers:
// the 50% band covered 47% (2024+) and 45% (2025+), so it is honest;
// the 80% band covered 74% and 74%, so it runs narrow out of time and
// the page says so. A nested walk-forward widening (scale 1.5x) and
// TVL-tercile and per-category bands were tried for v8 and dropped:
// the widening overshoots to 88–90% coverage on the outer splits, the
// tercile bands cover no better (74.5% / 74.2%), and no category has
// twelve tokened peers in the fit universe, so per-category bands cannot
// be fitted honestly. Second, verdicts: FARM / MARGINAL / SKIP from the
// farm's own economics — expected drop = odds x implied x (deposit/TVL)
// x 7% airdrop share on a 0.02%-of-TVL plan ($250–$10,000), fees the
// plan's own step costs (four gas fees; weekly checks are reads, free),
// FARM when the net after fees beats the T-bill return on the deposit
// and pays at least $25 an hour. The old $2-a-week fee and the tier
// capital are gone. Third, nearest priced peers per row: the five
// tokened protocols in the same category closest by TVL, actual market
// cap beside the model's prediction. Fourth, the shrink-k sweep: k = 20,
// 25, 30, 40 and the global curve all beat k = 10 on all four held-out
// tests under the old per-category-slope fit, but the shared-slope fit
// (one slope, shrunk intercepts) beats them all on LOO and CV, so the
// per-category-slope family is retired. Winsorising at 5/95 loses to
// 2/98 on all four tests and is dropped.
//
// Each row also carries its ranges, the farm's costed verdict, its nearest
// priced peers, and the 758-protocol ledger. All of it is computed here
// from the snapshot.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export const MODEL_VERSION = 'radar-8-shareslope10-odds-growth';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    source: string;
    a: number;
    b: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  low_usd: number;
  high_usd: number;
  p10_usd: number;
  p90_usd: number;
  odds: number;
  age_odds: number;
  category_odds: number;
  growth_logit_adj: number;
  ev_usd: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  deposit_usd: number;
  drop_usd: number;
  fees_usd: number;
  tbill_usd: number;
  net_usd: number;
  net_per_hour: number;
  farm_hours: number;
  farm_cost_usd: number;
  min_capital_usd: number;
  log_a: number;
  log_b: number;
  farm_steps: FarmStep[];
  peers: PeerRow[];
}

/** One nearest priced peer: a tokened protocol in the same category, closest by TVL. */
export interface PeerRow {
  name: string;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
  model_usd: number;
}

/** One category's summary for the dashboard's category panel. */
export interface CategoryStat {
  category: string;
  protocols: number;
  median_tvl_usd: number;
  top_name: string;
  top_slug: string;
  top_implied_usd: number;
  median_ratio: number;
  ratio_n: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One held-out error reading: median absolute log error and mean squared log error. */
export interface TestErrors {
  med_abs: number;
  msle: number;
}

/** One row of the keep/drop table: the term, the model's errors with and without it. */
export interface TermTest {
  term: string;
  short: string;
  loo_with: number;
  loo_without: number;
  wf1_with: number;
  wf1_without: number;
  wf2_with: number;
  wf2_without: number;
  cv_with: number;
  cv_without: number;
  verdict: 'KEEP' | 'DROP';
}

/** One category's shrunk curve: the shared global slope b with the
 * category's own intercept a, shrunk toward the global intercept with
 * weight w = n / (n + 10). */
export interface CategoryCurve {
  category: string;
  n: number;
  a: number;
  b: number;
  w: number;
}

/** Everything the model panel reports about the held-out tests. */
export interface HeldOutTests {
  universe: number;
  loo: TestErrors;
  wf1: TestErrors;
  wf2: TestErrors;
  cv: TestErrors;
  wf1_train: number;
  wf1_test: number;
  wf2_train: number;
  wf2_test: number;
  ratio_vs_flat: { loo: number; wf1: number; wf2: number; cv: number };
  ratio_vs_tvl: { loo: number; wf1: number; wf2: number; cv: number };
  ratio_vs_flat_medabs: number;
  terms: TermTest[];
  placebo_msle: number;
  placebo_med_abs: number;
  previous_msle: { loo: number; wf1: number; wf2: number; cv: number };
  flat_msle: { loo: number; wf1: number; wf2: number; cv: number };
  global_msle: { loo: number; wf1: number; wf2: number; cv: number };
  shrink10_msle: { loo: number; wf1: number; wf2: number; cv: number };
  shrink_k: number;
  loglog_a: number;
  loglog_b: number;
  loglog_n: number;
  loglog_r2: number;
  growth_slope: number;
  growth_r2: number;
  age_slope: number;
  age_r2: number;
  chain_k: number;
}

/** The predictive ranges: log-error quantiles from leave-one-out, their
 * multiplicative band factors, and the realised coverage of those bands on
 * later-listed peers (walk-forward). The 50% band is fitted, not asserted:
 * on 2024+ peers in the mid-40s% fell inside it, on 2025+ peers 45%; the 80% band
 * covered the mid-70s% out of time, so it runs narrow and the page says so. */
export interface RangeTests {
  q10: number;
  q25: number;
  q75: number;
  q90: number;
  f10: number;
  f25: number;
  f75: number;
  f90: number;
  loo_cov50: number;
  loo_cov80: number;
  wf1_cov50: number;
  wf1_cov80: number;
  wf2_cov50: number;
  wf2_cov80: number;
  wf1_n: number;
  wf2_n: number;
}

/** One error reading for the odds models: Brier score and log-loss, lower better. */
export interface OddsErrors {
  brier: number;
  logloss: number;
}

/** The held-out odds tests: age-only odds against the age+category blend, and the blend+growth against the blend, on two walk-forward splits and 5-fold CV. Brier and log-loss, lower better. The growth term's coefficient is fitted on each training set's Brier score only (grid -0.5..0.5), never on the test set. */
export interface OddsTests {
  universe: number;
  wf1_train: number;
  wf1_test: number;
  wf2_train: number;
  wf2_test: number;
  age: { wf1: OddsErrors; wf2: OddsErrors; cv: OddsErrors };
  blend: { wf1: OddsErrors; wf2: OddsErrors; cv: OddsErrors };
  growth: { wf1: OddsErrors; wf2: OddsErrors; cv: OddsErrors };
  blend_k: number;
  growth_beta: number;
  growth_mean: number;
  growth_sd: number;
}

/** One category's token odds, from the peers' own record. */
export interface CategoryOdds {
  category: string;
  n: number;
  tokened: number;
  raw_rate: number;
  rate: number;
}

/** One age cohort's token odds. */
export interface AgeCohort {
  bucket: string;
  n: number;
  tokened: number;
  raw_rate: number;
  rate: number;
}

/** The 758-protocol ledger. */
export interface Ledger {
  total: number;
  board: number;
  excluded: number;
  excluded_by_reason: { category: number; versioned: number; wrapped_word: number; exchange_prefix: number };
  trade: number;
  trade_mcap_pos: number;
  trade_mcap_nonpos: number;
  trade_no_mcap: number;
}

/** The integrity strip's numbers, all computed by main.ts on this run. */
export interface Integrity {
  watchlist_covered: number;
  watchlist_total: number;
  rows: number;
  steps_total: number;
  steps_naming: number;
  steps_length_ok: number;
  terms_kept: number;
  terms_dropped: number;
  top10_overlap: number;
  odds_tests_won: number;
  odds_tests_total: number;
  board_total_usd: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  loglog_a: number;
  loglog_b: number;
  loglog_n: number;
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  category_stats: CategoryStat[];
  category_curves: CategoryCurve[];
  tests: HeldOutTests;
  ranges: RangeTests;
  cohorts: AgeCohort[];
  category_odds: CategoryOdds[];
  odds_tests: OddsTests;
  global_odds: number;
  ledger: Ledger;
  integrity: Integrity;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function median(xs: number[]): number | null {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return null;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

function pct(sorted: number[], q: number): number {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
}

/** OLS y = a + b x. */
function ols(xs: number[], ys: number[]): { a: number; b: number; n: number; r2: number } {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (ys[i]! - my); syy += (ys[i]! - my) ** 2;
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  const a = my - b * mx;
  return { a, b, n, r2: syy === 0 ? 0 : (sxy * sxy) / (sxx * syy) };
}

/** A seeded PRNG (mulberry32) so the placebo permutation is identical on every run. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records a token at all. */
export function isTokened(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The version suffix that marks a versioned copy, not the canonical protocol (a trailing V2, v3 or 2.0 on the name). */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** The words that mark a wrapped or staked product, not the canonical protocol. */
const WRAPPED_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b/i;

/** The exchange names that mark an exchange-labelled row. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** The categories that are never scored: bridges, liquid (re)staking and centralised exchanges. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX',
]);

/** The reason a pre-token protocol is not rankable, if any. */
function exclusionReason(p: SnapshotProtocol): 'category' | 'versioned' | 'wrapped_word' | 'exchange_prefix' | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'category';
  if (VERSIONED.test(p.name)) return 'versioned';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped_word';
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'exchange_prefix';
  return null;
}

/** The pre-token protocols the radar scores, which are those it can score cleanly. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The median market-cap-per-TVL multiple, per category and globally, from the tokened protocols. Medians are clamped to [0.03, 1.00]; categories with fewer than five tokened protocols are not listed and fall back to the global median. */
function fitMultiples(protocols: SnapshotProtocol[]): {
  category: Map<string, { multiple: number; n: number }>;
  global: { multiple: number; n: number };
} {
  const ratios = protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({ cat: p.category ?? 'Other', r: p.mcap_usd! / p.tvl_usd }));
  const byCat = new Map<string, number[]>();
  for (const { cat, r } of ratios) {
    const arr = byCat.get(cat) ?? [];
    arr.push(r);
    byCat.set(cat, arr);
  }
  const category = new Map<string, { multiple: number; n: number }>();
  for (const [cat, rs] of byCat) {
    if (rs.length < 5) continue;
    const m = median(rs);
    if (m !== null) category.set(cat, { multiple: clamp(m, 0.03, 1), n: rs.length });
  }
  const gm = median(ratios.map((x) => x.r));
  return { category, global: { multiple: clamp(gm ?? 0, 0.03, 1), n: ratios.length } };
}

/** The log-log curve log(mcap) = a + b log(TVL): globally, and per category where the fit has at least five protocols. */
function fitLogLog(protocols: SnapshotProtocol[]): {
  global: { a: number; b: number; n: number; r2: number };
  byCat: Map<string, { a: number; b: number; n: number; r2: number }>;
} {
  const win = (xs: number[]): number[] => {
    const s = [...xs].sort((a, b) => a - b);
    const lo = pct(s, 0.02), hi = pct(s, 0.98);
    return xs.map((x) => clamp(x, lo, hi));
  };
  const fit = (set: SnapshotProtocol[]): { a: number; b: number; n: number; r2: number } => {
    const rows = set.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
    const xs = rows.map((p) => Math.log(p.tvl_usd));
    // Winsorise the log ratios, then rebuild log(mcap) from them: an extreme
    // ratio is capped, not an extreme market cap.
    const ys = win(rows.map((p) => Math.log(p.mcap_usd! / p.tvl_usd))).map(
      (r, i) => xs[i]! + r,
    );
    const { a, b, r2 } = ols(xs, ys);
    const bC = clamp(b, 0, 1);
    const aRefit = ys.reduce((s, y, i) => s + y - bC * xs[i]!, 0) / ys.length;
    return { a: aRefit, b: bC, n: rows.length, r2 };
  };
  const global = fit(protocols);
  const byCat = new Map<string, { a: number; b: number; n: number; r2: number }>();
  const cats = new Map<string, SnapshotProtocol[]>();
  for (const p of protocols) {
    const arr = cats.get(p.category ?? 'Other') ?? [];
    arr.push(p);
    cats.set(p.category ?? 'Other', arr);
  }
  for (const [cat, set] of cats) {
    const f = fit(set);
    if (f.n >= 5) byCat.set(cat, f);
  }
  return { global, byCat };
}

/** The shared-slope fit: ONE global slope b (from the same winsorised
 * log-log fit as fitLogLog), and each category's own intercept — the mean
 * of log(mcap) - b log(TVL) over its tokened protocols. Categories with
 * fewer than five tokened protocols take the global intercept whole.
 * One slope for all categories is fewer parameters than a slope per
 * category, and it is what the held-out tests prefer. */
function fitSharedSlope(protocols: SnapshotProtocol[]): {
  global: { a: number; b: number; n: number; r2: number };
  byCat: Map<string, { a: number; n: number }>;
} {
  const rows = protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const lrs = rows.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)).sort((a, b) => a - b);
  const lo = pct(lrs, 0.02), hi = pct(lrs, 0.98);
  const xs = rows.map((p) => Math.log(p.tvl_usd));
  const ys = rows.map((p, i) => xs[i]! + clamp(Math.log(p.mcap_usd! / p.tvl_usd), lo, hi));
  const { a, b, r2 } = ols(xs, ys);
  const bC = clamp(b, 0, 1);
  const aRefit = ys.reduce((s, y, i) => s + y - bC * xs[i]!, 0) / ys.length;
  const byCat = new Map<string, { a: number; n: number }>();
  const cats = new Map<string, number[]>();
  for (let i = 0; i < rows.length; i++) {
    const arr = cats.get(rows[i]!.category ?? 'Other') ?? [];
    arr.push(ys[i]! - bC * xs[i]!);
    cats.set(rows[i]!.category ?? 'Other', arr);
  }
  for (const [cat, vals] of cats) {
    if (vals.length < 5) continue;
    byCat.set(cat, { a: vals.reduce((s, v) => s + v, 0) / vals.length, n: vals.length });
  }
  return { global: { a: aRefit, b: bC, n: rows.length, r2 }, byCat };
}

/** A category's shared-slope curve under a fit: the global slope with the
 * category's intercept shrunk toward the global intercept, weight
 * w = n / (n + shrinkK). Categories without their own intercept (fewer
 * than five tokened protocols) take the global curve whole (w = 0). */
export function sharedCurve(
  fit: Fit,
  category: string | null,
  shrinkK: number,
): { a: number; b: number; n: number; w: number } {
  const g = fit.ss.global;
  const f = fit.ss.byCat.get(category ?? 'Other');
  if (!f) return { a: g.a, b: g.b, n: 0, w: 0 };
  const w = f.n / (f.n + shrinkK);
  return { a: w * f.a + (1 - w) * g.a, b: g.b, n: f.n, w };
}

/** The chain coefficient on the fitted model's residuals: the log-ratio difference between chains, if any. Fitted on the previous model's prediction as the base, so the coefficient is the chain signal the old model left unexplained. */
function fitChainK(fit: { mult: ReturnType<typeof fitMultiples> }, protocols: SnapshotProtocol[]): number {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const m = fit.mult.category.get(p.category ?? 'Other')?.multiple ?? fit.mult.global.multiple;
    let base = p.tvl_usd * m;
    const g = clamp(p.change_7d ?? 0, -60, 120);
    base *= 1 + (g / 100) * 0.5;
    const age = ageDaysFor(p) ?? 365;
    base *= 0.6 + (Math.min(Math.max(age, 0), 1095) / 1095) * 0.4;
    if (base <= 0) continue;
    xs.push(Math.log(Math.max(1, p.chains.length)));
    ys.push(Math.log(p.mcap_usd / base));
  }
  return ols(xs, ys).b;
}

/** Which terms a model variant uses. `shrinkK` is the prior strength for the partial pooling of a per-category log-log fit toward the global fit: the category weight is w = n / (n + shrinkK). Absent or 0 means the unshrunk category fit. `sharedSlope` means one global slope with per-category intercepts shrunk toward the global intercept — the v8 model — instead of a slope per category. */
interface Variant {
  sizeSlope: boolean;
  categorySplit: boolean;
  growth: boolean;
  age: boolean;
  chain: boolean;
  shrinkK?: number;
  sharedSlope?: boolean;
}

/** A category's shrunk log-log curve under a fit: the blended (a, b) the board uses, the category's weight w, and its tokened count n. Categories without their own fit (fewer than five tokened protocols) take the global curve whole (w = 0). */
export function shrunkCurve(
  fit: Fit,
  category: string | null,
  shrinkK: number,
): { a: number; b: number; n: number; w: number } {
  const g = fit.ll.global;
  const f = fit.ll.byCat.get(category ?? 'Other');
  if (!f) return { a: g.a, b: g.b, n: 0, w: 0 };
  const w = f.n / (f.n + shrinkK);
  return { a: w * f.a + (1 - w) * g.a, b: w * f.b + (1 - w) * g.b, n: f.n, w };
}

/** Everything one fitted variant needs to predict. */
interface Fit {
  mult: ReturnType<typeof fitMultiples>;
  ll: ReturnType<typeof fitLogLog>;
  ss: ReturnType<typeof fitSharedSlope>;
  chainK: number;
}

function fitAll(train: SnapshotProtocol[]): Fit {
  const mult = fitMultiples(train);
  const ll = fitLogLog(train);
  const ss = fitSharedSlope(train);
  const chainK = fitChainK({ mult }, train);
  return { mult, ll, ss, chainK };
}

/** The variant's prediction for a protocol's market cap: the log-log size curve or a flat multiple, times the growth, age and chain factors the variant keeps. */
function predictValue(fit: Fit, v: Variant, p: SnapshotProtocol): number {
  let base: number;
  if (v.sizeSlope) {
    const g = fit.ll.global;
    const logPredGlob = g.a + g.b * Math.log(p.tvl_usd);
    if (!v.categorySplit) {
      base = Math.exp(logPredGlob);
    } else if (v.sharedSlope) {
      // One global slope, per-category intercepts shrunk toward the global
      // intercept: the v8 model.
      const c = sharedCurve(fit, p.category, v.shrinkK ?? 10);
      base = Math.exp(c.a + c.b * Math.log(p.tvl_usd));
    } else if (v.shrinkK !== undefined && v.shrinkK > 0) {
      // Partial pooling: blend the category and global log-predictions,
      // weight w = n/(n+k) on the category fit.
      const c = shrunkCurve(fit, p.category, v.shrinkK);
      base = Math.exp(c.a + c.b * Math.log(p.tvl_usd));
    } else {
      const f = fit.ll.byCat.get(p.category ?? 'Other');
      base = f ? Math.exp(f.a + f.b * Math.log(p.tvl_usd)) : Math.exp(logPredGlob);
    }
  } else {
    const m = v.categorySplit
      ? (fit.mult.category.get(p.category ?? 'Other')?.multiple ?? fit.mult.global.multiple)
      : fit.mult.global.multiple;
    base = p.tvl_usd * m;
  }
  let value = base;
  if (v.growth) {
    const g = clamp(p.change_7d ?? 0, -60, 120);
    value *= 1 + (g / 100) * 0.5;
  }
  if (v.age) {
    const age = ageDaysFor(p) ?? 365;
    value *= 0.6 + (Math.min(Math.max(age, 0), 1095) / 1095) * 0.4;
  }
  if (v.chain) value *= Math.exp(fit.chainK * Math.log(Math.max(1, p.chains.length)));
  return Math.max(1, value);
}

/** The snapshot date this build scores from, so the variant fits can read ages. */
let asOfForFits = '2026-11-14';
function ageDaysFor(p: SnapshotProtocol): number | null {
  return ageDays(asOfForFits, p.listed_at);
}

/** Median absolute log error and mean squared log error on a test set. */
function errors(fit: Fit, v: Variant, test: SnapshotProtocol[]): TestErrors {
  const errs = test
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => Math.log(p.mcap_usd!) - Math.log(predictValue(fit, v, p)));
  const med = median(errs.map((e) => Math.abs(e))) ?? 0;
  const msle = errs.reduce((s, e) => s + e * e, 0) / Math.max(1, errs.length);
  return { med_abs: round3(med), msle: round3(msle) };
}

/** The baseline predictions: a flat multiple, and market cap equal to TVL. */
function baselineErrors(test: SnapshotProtocol[], kind: 'flat' | 'tvl'): TestErrors {
  const errs = test
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => Math.log(p.mcap_usd!) - Math.log(kind === 'flat' ? p.tvl_usd * 0.25 : p.tvl_usd));
  const med = median(errs.map((e) => Math.abs(e))) ?? 0;
  return { med_abs: round3(med), msle: round3(errs.reduce((s, e) => s + e * e, 0) / Math.max(1, errs.length)) };
}

/** Leave-one-out errors over the 95. */
function looErrors(universe: SnapshotProtocol[], v: Variant): TestErrors {
  const errs: number[] = [];
  for (let i = 0; i < universe.length; i++) {
    const train = universe.filter((_, j) => j !== i);
    const fit = fitAll(train);
    const p = universe[i]!;
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    errs.push(Math.log(p.mcap_usd) - Math.log(predictValue(fit, v, p)));
  }
  const med = median(errs.map((e) => Math.abs(e))) ?? 0;
  return { med_abs: round3(med), msle: round3(errs.reduce((s, e) => s + e * e, 0) / Math.max(1, errs.length)) };
}

/** Walk-forward errors: train on the earlier listing years, test on the later ones. */
function wfErrors(universe: SnapshotProtocol[], v: Variant, cutYear: number): TestErrors {
  const train = universe.filter((p) => p.listed_at !== null && Number(p.listed_at.slice(0, 4)) < cutYear);
  const test = universe.filter((p) => p.listed_at !== null && Number(p.listed_at.slice(0, 4)) >= cutYear);
  const fit = fitAll(train);
  return errors(fit, v, test);
}

/** 5-fold cross-validation errors: folds by listing date, every fifth protocol in date order held out in turn. */
function cvErrors(universe: SnapshotProtocol[], v: Variant): TestErrors {
  const sorted = [...universe].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : 0));
  const errs: number[] = [];
  for (let f = 0; f < 5; f++) {
    const test = sorted.filter((_, i) => i % 5 === f);
    const train = sorted.filter((_, i) => i % 5 !== f);
    const fit = fitAll(train);
    for (const p of test) {
      if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
      errs.push(Math.log(p.mcap_usd) - Math.log(predictValue(fit, v, p)));
    }
  }
  const med = median(errs.map((e) => Math.abs(e))) ?? 0;
  return { med_abs: round3(med), msle: round3(errs.reduce((s, e) => s + e * e, 0) / Math.max(1, errs.length)) };
}

/** The v3 model as a variant: category medians, growth and age factors, no size slope. Its errors are computed by refitting the multiples on each train set, so the comparison with the new model is honest — the old model's published constants were fitted on all the data and would flatter it. */
const PREV: Variant = { sizeSlope: false, categorySplit: true, growth: true, age: true, chain: false };

function previousErrors(universe: SnapshotProtocol[]): { loo: number; wf1: number; wf2: number; cv: number } {
  const err = (fit: Fit, test: SnapshotProtocol[]): number => {
    const errs = test
      .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
      .map((p) => Math.log(p.mcap_usd!) - Math.log(predictValue(fit, PREV, p)));
    return round3(errs.reduce((s, e) => s + e * e, 0) / Math.max(1, errs.length));
  };
  const loo: number[] = [];
  for (let i = 0; i < universe.length; i++) {
    const train = universe.filter((_, j) => j !== i);
    const fit = fitAll(train);
    const p = universe[i]!;
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    loo.push(Math.log(p.mcap_usd) - Math.log(predictValue(fit, PREV, p)));
  }
  const looMsle = round3(loo.reduce((s, e) => s + e * e, 0) / Math.max(1, loo.length));
  const wf1Fit = fitAll(universe.filter((p) => p.listed_at !== null && Number(p.listed_at.slice(0, 4)) < 2024));
  const wf1 = err(wf1Fit, universe.filter((p) => p.listed_at !== null && Number(p.listed_at.slice(0, 4)) >= 2024));
  const wf2Fit = fitAll(universe.filter((p) => p.listed_at !== null && Number(p.listed_at.slice(0, 4)) < 2025));
  const wf2 = err(wf2Fit, universe.filter((p) => p.listed_at !== null && Number(p.listed_at.slice(0, 4)) >= 2025));
  const cv = cvErrors(universe, PREV).msle;
  return { loo: looMsle, wf1, wf2, cv };
}

/** The full held-out test suite: every term tested against the model with it, on leave-one-out, on two walk-forward splits, and on 5-fold cross-validation. */
export function runHeldOutTests(snapshot: Snapshot): HeldOutTests {
  asOfForFits = snapshot.as_of;
  const universe = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.listed_at !== null && p.change_7d !== null,
  );
  const wf1Train = universe.filter((p) => Number(p.listed_at!.slice(0, 4)) < 2024).length;
  const wf1Test = universe.filter((p) => Number(p.listed_at!.slice(0, 4)) >= 2024).length;
  const wf2Train = universe.filter((p) => Number(p.listed_at!.slice(0, 4)) < 2025).length;
  const wf2Test = universe.filter((p) => Number(p.listed_at!.slice(0, 4)) >= 2025).length;

  // The v8 model: SHARED-SLOPE — one global slope, per-category
  // intercepts shrunk toward the global intercept with prior strength 10.
  // It beats SHRINK10 (per-category slopes) on all four held-out tests
  // and beats the single global curve on LOO and CV; the category split
  // is kept deliberately, because a single global curve ranks strictly
  // by TVL.
  const V8: Variant = { sizeSlope: true, categorySplit: true, growth: false, age: false, chain: false, shrinkK: 10, sharedSlope: true };
  const V8_PLAIN: Variant = { sizeSlope: true, categorySplit: true, growth: false, age: false, chain: false, shrinkK: 0, sharedSlope: true };
  const V8_GROWTH: Variant = { ...V8, growth: true };
  const V8_AGE: Variant = { ...V8, age: true };
  const V8_CHAIN: Variant = { ...V8, chain: true };
  const V5_FLAT: Variant = { sizeSlope: false, categorySplit: false, growth: false, age: false, chain: false };
  const V4GLOBAL: Variant = { sizeSlope: true, categorySplit: false, growth: false, age: false, chain: false };
  const V7SHRINK10: Variant = { sizeSlope: true, categorySplit: true, growth: false, age: false, chain: false, shrinkK: 10 };

  const loo = looErrors(universe, V8);
  const wf1 = wfErrors(universe, V8, 2024);
  const wf2 = wfErrors(universe, V8, 2025);
  const cv = cvErrors(universe, V8);

  const term = (name: string, short: string, withTerm: Variant, withoutTerm: Variant): TermTest => {
    const lw = looErrors(universe, withTerm);
    const lwo = looErrors(universe, withoutTerm);
    const w1w = wfErrors(universe, withTerm, 2024);
    const w1wo = wfErrors(universe, withoutTerm, 2024);
    const w2w = wfErrors(universe, withTerm, 2025);
    const w2wo = wfErrors(universe, withoutTerm, 2025);
    const cvw = cvErrors(universe, withTerm);
    const cvwo = cvErrors(universe, withoutTerm);
    // A term stays only if the model WITH it beats the model WITHOUT it on all four tests.
    const wins = lw.msle < lwo.msle && w1w.msle < w1wo.msle && w2w.msle < w2wo.msle && cvw.msle < cvwo.msle;
    return {
      term: name,
      short,
      loo_with: lw.msle, loo_without: lwo.msle,
      wf1_with: w1w.msle, wf1_without: w1wo.msle,
      wf2_with: w2w.msle, wf2_without: w2wo.msle,
      cv_with: cvw.msle, cv_without: cvwo.msle,
      verdict: wins ? 'KEEP' : 'DROP',
    };
  };
  const terms: TermTest[] = [
    term('Size slope (log-log vs flat multiple)', 'Size slope', V8, V5_FLAT),
    term('Shrinkage (shrunk vs unshrunk intercepts)', 'Shrinkage', V8, V8_PLAIN),
    term('Growth (7-day change)', 'Growth', V8_GROWTH, V8),
    term('Age (log age)', 'Age', V8_AGE, V8),
    term('Chain count', 'Chain count', V8_CHAIN, V8),
  ];

  // The global log-log (v4's model) on the same four tests, for the model
  // comparison table: the category split's measured cost against it.
  const globalLoo = looErrors(universe, V4GLOBAL);
  const globalWf1 = wfErrors(universe, V4GLOBAL, 2024);
  const globalWf2 = wfErrors(universe, V4GLOBAL, 2025);
  const globalCv = cvErrors(universe, V4GLOBAL);

  // The v7 model (SHRINK10, per-category slopes) on the same four tests:
  // the improvement the shared slope buys, in the open.
  const s10Loo = looErrors(universe, V7SHRINK10);
  const s10Wf1 = wfErrors(universe, V7SHRINK10, 2024);
  const s10Wf2 = wfErrors(universe, V7SHRINK10, 2025);
  const s10Cv = cvErrors(universe, V7SHRINK10);

  const flatLoo = baselineErrors(universe, 'flat');
  const flatWf1 = baselineErrors(universe.filter((p) => Number(p.listed_at!.slice(0, 4)) >= 2024), 'flat');
  const flatWf2 = baselineErrors(universe.filter((p) => Number(p.listed_at!.slice(0, 4)) >= 2025), 'flat');
  const flatCv = flatLoo;
  const tvlLoo = baselineErrors(universe, 'tvl');
  const tvlWf1 = baselineErrors(universe.filter((p) => Number(p.listed_at!.slice(0, 4)) >= 2024), 'tvl');
  const tvlWf2 = baselineErrors(universe.filter((p) => Number(p.listed_at!.slice(0, 4)) >= 2025), 'tvl');
  // The flat and TVL baselines ignore the training set, so their 5-fold CV
  // error is their error on the whole universe — the same number as LOO.

  // Placebo: market caps permuted across the 95 (seed 42). If the model still
  // looked good, the tests would be meaningless — it must collapse to the baseline.
  const rand = mulberry32(42);
  const mcaps = universe.map((p) => p.mcap_usd!);
  for (let i = mcaps.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [mcaps[i], mcaps[j]] = [mcaps[j]!, mcaps[i]!];
  }
  const permuted = universe.map((p, i) => ({ ...p, mcap_usd: mcaps[i]! }));
  const placebo = looErrors(permuted, V8);

  const previous = previousErrors(universe);

  // The board's own fit, on all 128 tokened protocols with a market cap above zero.
  const llAll = fitLogLog(snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0));

  // The fitted slopes that explain why the growth and age terms were dropped:
  // on all 128 traded tokens, with the same defaults the model uses (unknown
  // age 365 days, unknown 7-day change 0, change clamped to -60..120).
  const rows128 = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const slopeYs = rows128.map((p) => Math.log(p.mcap_usd! / p.tvl_usd));
  const growthFit = ols(
    rows128.map((p) => clamp(p.change_7d ?? 0, -60, 120)),
    slopeYs,
  );
  const ageFit = ols(
    rows128.map((p) => Math.log(Math.max(1, ageDays(snapshot.as_of, p.listed_at) ?? 365))),
    slopeYs,
  );
  const chainK = fitChainK({ mult: fitMultiples(universe) }, universe);

  return {
    universe: universe.length,
    loo, wf1, wf2, cv,
    wf1_train: wf1Train, wf1_test: wf1Test,
    wf2_train: wf2Train, wf2_test: wf2Test,
    ratio_vs_flat: {
      loo: round3(flatLoo.msle / loo.msle),
      wf1: round3(flatWf1.msle / wf1.msle),
      wf2: round3(flatWf2.msle / wf2.msle),
      cv: round3(flatCv.msle / cv.msle),
    },
    ratio_vs_tvl: {
      loo: round3(tvlLoo.msle / loo.msle),
      wf1: round3(tvlWf1.msle / wf1.msle),
      wf2: round3(tvlWf2.msle / wf2.msle),
      cv: round3(tvlLoo.msle / cv.msle),
    },
    ratio_vs_flat_medabs: round3(flatLoo.med_abs / loo.med_abs),
    terms,
    placebo_msle: placebo.msle,
    placebo_med_abs: placebo.med_abs,
    previous_msle: previous,
    flat_msle: { loo: flatLoo.msle, wf1: flatWf1.msle, wf2: flatWf2.msle, cv: flatCv.msle },
    global_msle: { loo: globalLoo.msle, wf1: globalWf1.msle, wf2: globalWf2.msle, cv: globalCv.msle },
    shrink10_msle: { loo: s10Loo.msle, wf1: s10Wf1.msle, wf2: s10Wf2.msle, cv: s10Cv.msle },
    shrink_k: 10,
    loglog_a: round4(llAll.global.a),
    loglog_b: round4(llAll.global.b),
    loglog_n: llAll.global.n,
    loglog_r2: round3(llAll.global.r2),
    growth_slope: round4(growthFit.b),
    growth_r2: round4(growthFit.r2),
    age_slope: round4(ageFit.b),
    age_r2: round4(ageFit.r2),
    chain_k: round4(chainK),
  };
}

/** Leave-one-out log errors, one per held-out protocol, for a variant. */
function looErrorList(universe: SnapshotProtocol[], v: Variant): number[] {
  const errs: number[] = [];
  for (let i = 0; i < universe.length; i++) {
    const train = universe.filter((_, j) => j !== i);
    const fit = fitAll(train);
    const p = universe[i]!;
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    errs.push(Math.log(p.mcap_usd) - Math.log(predictValue(fit, v, p)));
  }
  return errs;
}

/** Walk-forward log errors on an explicit train/test split. */
function wfErrorList(train: SnapshotProtocol[], test: SnapshotProtocol[], v: Variant): number[] {
  const fit = fitAll(train);
  return test
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => Math.log(p.mcap_usd!) - Math.log(predictValue(fit, v, p)));
}

/** A quantile of a sorted array, linear interpolation. */
function quantileOf(sorted: number[], q: number): number {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (i - lo);
}

/** The predictive ranges, fitted from the model's own leave-one-out log
 * errors, and their realised coverage on later-listed peers. The board's
 * bands use the full-fit quantiles; the honesty numbers are the honest
 * out-of-time check — quantiles fitted on the training set's LOO errors
 * only, coverage measured on the later-listed test set — so they are not
 * flattered by fitting the intervals to the protocols they are tested on.
 * The 50% band is honest (mid-40s% realised); the 80% band runs narrow
 * out of time (mid-70s% realised) and the page says so plainly. */
export function runRangeTests(snapshot: Snapshot): RangeTests {
  asOfForFits = snapshot.as_of;
  const universe = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.listed_at !== null && p.change_7d !== null,
  );
  const V8: Variant = { sizeSlope: true, categorySplit: true, growth: false, age: false, chain: false, shrinkK: 10, sharedSlope: true };
  const errs = looErrorList(universe, V8);
  const sorted = [...errs].sort((a, b) => a - b);
  const q10 = round4(quantileOf(sorted, 0.1));
  const q25 = round4(quantileOf(sorted, 0.25));
  const q75 = round4(quantileOf(sorted, 0.75));
  const q90 = round4(quantileOf(sorted, 0.9));
  const cov = (es: number[], lo: number, hi: number): number =>
    Math.round((es.filter((e) => e >= lo && e <= hi).length / Math.max(1, es.length)) * 1000) / 1000;
  const honesty = (cutYear: number): { cov50: number; cov80: number; n: number } => {
    const train = universe.filter((p) => Number(p.listed_at!.slice(0, 4)) < cutYear);
    const test = universe.filter((p) => Number(p.listed_at!.slice(0, 4)) >= cutYear);
    const trainErrs = looErrorList(train, V8);
    const ts = [...trainErrs].sort((a, b) => a - b);
    const testErrs = wfErrorList(train, test, V8);
    return {
      cov50: cov(testErrs, quantileOf(ts, 0.25), quantileOf(ts, 0.75)),
      cov80: cov(testErrs, quantileOf(ts, 0.1), quantileOf(ts, 0.9)),
      n: test.length,
    };
  };
  const wf1 = honesty(2024);
  const wf2 = honesty(2025);
  return {
    q10, q25, q75, q90,
    f10: round3(Math.exp(q10)),
    f25: round3(Math.exp(q25)),
    f75: round3(Math.exp(q75)),
    f90: round3(Math.exp(q90)),
    loo_cov50: cov(errs, q25, q75),
    loo_cov80: cov(errs, q10, q90),
    wf1_cov50: wf1.cov50, wf1_cov80: wf1.cov80,
    wf2_cov50: wf2.cov50, wf2_cov80: wf2.cov80,
    wf1_n: wf1.n, wf2_n: wf2.n,
  };
}

/** Pool adjacent violators so a rate never falls with age: two passes, weighted by the (smoothed) counts. */
function poolRates(rates: number[], counts: number[]): number[] {
  const out = [...rates];
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < out.length; i++) {
      if (out[i]! < out[i - 1]!) {
        const w = counts[i - 1]! + counts[i]!;
        const pooled = (out[i - 1]! * counts[i - 1]! + out[i]! * counts[i]!) / w;
        out[i - 1] = pooled;
        out[i] = pooled;
      }
    }
  }
  return out;
}

/** Everything one odds fit needs: the global peer rate, the five pooled age-cohort rates, each category's smoothed rate with its count, and the fitted 7-day-growth term (coefficient, mean and standard deviation of the standardised growth on the training set). */
interface OddsFit {
  global: number;
  ageRates: number[];
  cat: Map<string, { rate: number; n: number }>;
  growthBeta: number;
  growthMean: number;
  growthSd: number;
}

/** The odds fit on a training set: age-cohort rates and category rates, each add-10 smoothed toward the global peer rate, age rates pooled so they never fall with age — plus the growth term's coefficient, fitted on the training set's Brier score only (grid -0.5..0.5 over the standardised 7-day change, clamped to -60..120). The coefficient is negative and stable across splits: recent growth lowers launch odds once age and category are accounted for. */
function fitOdds(train: SnapshotProtocol[], asOf: string): OddsFit {
  const dated = train.filter((p) => p.listed_at !== null);
  const global = dated.filter((p) => isTokened(p)).length / Math.max(1, dated.length);
  const bounds = [
    { min: 0, max: 182 },
    { min: 183, max: 365 },
    { min: 366, max: 730 },
    { min: 731, max: 1095 },
    { min: 1096, max: Infinity },
  ];
  const rawRates: number[] = [];
  const counts: number[] = [];
  for (const b of bounds) {
    const inBucket = dated.filter((p) => {
      const a = ageDays(asOf, p.listed_at) ?? -1;
      return a >= b.min && a <= b.max;
    });
    const tokened = inBucket.filter((p) => isTokened(p)).length;
    rawRates.push((tokened + 10 * global) / (inBucket.length + 10));
    counts.push(inBucket.length + 10);
  }
  const ageRates = poolRates(rawRates, counts);
  const catCounts = new Map<string, { n: number; k: number }>();
  for (const p of dated) {
    const c = p.category ?? 'Other';
    const e = catCounts.get(c) ?? { n: 0, k: 0 };
    e.n++;
    if (isTokened(p)) e.k++;
    catCounts.set(c, e);
  }
  const cat = new Map<string, { rate: number; n: number }>();
  for (const [c, e] of catCounts) cat.set(c, { rate: (e.k + 10 * global) / (e.n + 10), n: e.n });
  const fit: OddsFit = { global, ageRates, cat, growthBeta: 0, growthMean: 0, growthSd: 1 };
  // Fit the growth coefficient on this training set only: the beta that
  // minimises the training set's Brier score, over a coarse grid.
  const zs = dated.map((p) => clamp(p.change_7d ?? 0, -60, 120) / 100);
  const mean = zs.reduce((s, z) => s + z, 0) / Math.max(1, zs.length);
  const sd = Math.sqrt(zs.reduce((s, z) => s + (z - mean) ** 2, 0) / Math.max(1, zs.length)) || 1;
  let bestBeta = 0, bestBrier = Infinity;
  for (const beta of [-0.5, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.5]) {
    let brier = 0;
    for (const q of dated) {
      const z = (clamp(q.change_7d ?? 0, -60, 120) / 100 - mean) / sd;
      const qq = clamp(sigmoid(blendLogitBase(q, fit, asOf) + beta * z), 0.05, 0.95);
      brier += (qq - (isTokened(q) ? 1 : 0)) ** 2;
    }
    if (brier < bestBrier) { bestBrier = brier; bestBeta = beta; }
  }
  fit.growthBeta = bestBeta;
  fit.growthMean = round4(mean);
  fit.growthSd = round4(sd);
  return fit;
}

/** The standardised 7-day growth for the odds' growth term: the clamped change, centred and scaled by the training set's mean and deviation. Unknown change counts as zero growth. */
function growthZ(p: SnapshotProtocol, fit: OddsFit): number {
  return (clamp(p.change_7d ?? 0, -60, 120) / 100 - fit.growthMean) / fit.growthSd;
}

/** The age+category blend in log-odds, before the growth term. */
function blendLogitBase(p: SnapshotProtocol, fit: OddsFit, asOf: string): number {
  const idx = ageBucketIdx(ageDays(asOf, p.listed_at));
  const ageRate = idx === null ? fit.global : fit.ageRates[idx]!;
  const entry = fit.cat.get(p.category ?? 'Other');
  const catRate = entry ? entry.rate : fit.global;
  const w = entry ? entry.n / (entry.n + 10) : 0;
  return logit(ageRate) + w * (logit(catRate) - logit(fit.global));
}

const logit = (r: number): number => {
  const c = clamp(r, 1e-6, 1 - 1e-6);
  return Math.log(c / (1 - c));
};
const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

/** The age bucket index for an age in days. */
function ageBucketIdx(age: number | null): number | null {
  if (age === null) return null;
  return age <= 182 ? 0 : age <= 365 ? 1 : age <= 730 ? 2 : age <= 1095 ? 3 : 4;
}

/** The age cohorts' token odds, from the peers' own record: smoothed toward the global peer rate and pooled so the rates do not fall with age. */
export function ageCohorts(snapshot: Snapshot): { cohorts: AgeCohort[]; global: number } {
  const dated = snapshot.protocols.filter((p) => p.listed_at !== null);
  const fit = fitOdds(snapshot.protocols, snapshot.as_of);
  const labels = ['0–6m', '6–12m', '1–2y', '2–3y', '3y+'];
  const bounds = [
    { min: 0, max: 182 },
    { min: 183, max: 365 },
    { min: 366, max: 730 },
    { min: 731, max: 1095 },
    { min: 1096, max: Infinity },
  ];
  const cohorts: AgeCohort[] = bounds.map((b, i) => {
    const inBucket = dated.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at) ?? -1;
      return a >= b.min && a <= b.max;
    });
    const tokened = inBucket.filter((p) => isTokened(p)).length;
    const n = inBucket.length;
    return { bucket: labels[i]!, n, tokened, raw_rate: n > 0 ? round4(tokened / n) : 0, rate: round4(fit.ageRates[i]!) };
  });
  return { cohorts, global: round4(fit.global) };
}

/** The blended odds for one protocol: the age cohort's rate, moved in log-odds toward the category's rate by w = n_cat / (n_cat + 10) of the category's deviation from the global rate, plus the fitted growth term (beta x standardised 7-day change), clamped to [5%, 95%]. Unknown age takes the global rate; an unseen category takes the global rate with weight zero. */
function blendOddsFor(p: SnapshotProtocol, fit: OddsFit, asOf: string): { odds: number; ageRate: number; catRate: number; growthLogitAdj: number } {
  const idx = ageBucketIdx(ageDays(asOf, p.listed_at));
  const ageRate = idx === null ? fit.global : fit.ageRates[idx]!;
  const entry = fit.cat.get(p.category ?? 'Other');
  const catRate = entry ? entry.rate : fit.global;
  const growthLogitAdj = round4(fit.growthBeta * growthZ(p, fit));
  const x = blendLogitBase(p, fit, asOf) + growthLogitAdj;
  return { odds: round4(clamp(sigmoid(x), 0.05, 0.95)), ageRate, catRate, growthLogitAdj };
}

/** The age-only odds for one protocol: its cohort's pooled rate, or the global rate for unknown age. */
function ageOnlyOddsFor(p: SnapshotProtocol, fit: OddsFit, asOf: string): number {
  const idx = ageBucketIdx(ageDays(asOf, p.listed_at));
  return idx === null ? fit.global : fit.ageRates[idx]!;
}

/** The held-out odds tests: the age+category blend against age alone, on two walk-forward splits and 5-fold CV (folds by listing date). Brier and log-loss, lower better. */
export function runOddsTests(snapshot: Snapshot): OddsTests {
  const asOf = snapshot.as_of;
  const dated = snapshot.protocols.filter((p) => p.listed_at !== null);
  const sorted = [...dated].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : 0));
  // mode 0 = age only, 1 = age+category blend, 2 = blend + growth term.
  const score = (test: SnapshotProtocol[], fit: OddsFit, mode: number): OddsErrors => {
    let brier = 0, ll = 0;
    for (const p of test) {
      const q = mode === 0 ? ageOnlyOddsFor(p, fit, asOf)
        : mode === 1 ? clamp(sigmoid(blendLogitBase(p, fit, asOf)), 0.05, 0.95)
        : blendOddsFor(p, fit, asOf).odds;
      const y = isTokened(p) ? 1 : 0;
      brier += (q - y) ** 2;
      ll += -(y * Math.log(Math.max(1e-9, q)) + (1 - y) * Math.log(Math.max(1e-9, 1 - q)));
    }
    return { brier: round4(brier / Math.max(1, test.length)), logloss: round4(ll / Math.max(1, test.length)) };
  };
  const wf = (cut: string): { age: OddsErrors; blend: OddsErrors; growth: OddsErrors; train: number; test: number } => {
    const train = dated.filter((p) => p.listed_at! < cut);
    const test = dated.filter((p) => p.listed_at! >= cut);
    const fit = fitOdds(train, asOf);
    return { age: score(test, fit, 0), blend: score(test, fit, 1), growth: score(test, fit, 2), train: train.length, test: test.length };
  };
  const wf1 = wf('2024-01-01');
  const wf2 = wf('2025-01-01');
  let ageBrier = 0, ageLl = 0, blendBrier = 0, blendLl = 0, growthBrier = 0, growthLl = 0, n = 0;
  for (let f = 0; f < 5; f++) {
    const test = sorted.filter((_, i) => i % 5 === f);
    const train = sorted.filter((_, i) => i % 5 !== f);
    const fit = fitOdds(train, asOf);
    const a = score(test, fit, 0);
    const b = score(test, fit, 1);
    const g = score(test, fit, 2);
    ageBrier += a.brier * test.length;
    ageLl += a.logloss * test.length;
    blendBrier += b.brier * test.length;
    blendLl += b.logloss * test.length;
    growthBrier += g.brier * test.length;
    growthLl += g.logloss * test.length;
    n += test.length;
  }
  // The production fit, on all dated protocols: its growth coefficient is
  // the one the board actually uses.
  const fullFit = fitOdds(snapshot.protocols, asOf);
  return {
    universe: dated.length,
    wf1_train: wf1.train, wf1_test: wf1.test,
    wf2_train: wf2.train, wf2_test: wf2.test,
    age: {
      wf1: wf1.age, wf2: wf2.age,
      cv: { brier: round4(ageBrier / Math.max(1, n)), logloss: round4(ageLl / Math.max(1, n)) },
    },
    blend: {
      wf1: wf1.blend, wf2: wf2.blend,
      cv: { brier: round4(blendBrier / Math.max(1, n)), logloss: round4(blendLl / Math.max(1, n)) },
    },
    growth: {
      wf1: wf1.growth, wf2: wf2.growth,
      cv: { brier: round4(growthBrier / Math.max(1, n)), logloss: round4(growthLl / Math.max(1, n)) },
    },
    blend_k: 10,
    growth_beta: fullFit.growthBeta,
    growth_mean: fullFit.growthMean,
    growth_sd: fullFit.growthSd,
  };
}

/** The category odds for the dashboard's odds panel: categories with at least fifteen dated protocols, largest first. */
export function categoryOddsList(snapshot: Snapshot): CategoryOdds[] {
  const fit = fitOdds(snapshot.protocols, snapshot.as_of);
  const dated = snapshot.protocols.filter((p) => p.listed_at !== null);
  const counts = new Map<string, { n: number; k: number }>();
  for (const p of dated) {
    const c = p.category ?? 'Other';
    const e = counts.get(c) ?? { n: 0, k: 0 };
    e.n++;
    if (isTokened(p)) e.k++;
    counts.set(c, e);
  }
  const out: CategoryOdds[] = [];
  for (const [c, e] of counts) {
    if (e.n < 15) continue;
    const rate = fit.cat.get(c)!.rate;
    out.push({ category: c, n: e.n, tokened: e.k, raw_rate: round4(e.k / e.n), rate: round4(rate) });
  }
  return out.sort((a, b) => b.n - a.n);
}

/** The nearest priced peers for one board row: tokened protocols in the same
 * category, closest by TVL, with each peer's actual market cap beside what
 * the fitted curve predicts for its TVL — so the reader can see the model's
 * errors on real neighbours instead of taking the figure on trust. */
export function nearestPeers(p: SnapshotProtocol, snapshot: Snapshot): PeerRow[] {
  const fit = fitAll(snapshot.protocols.filter((q) => q.mcap_usd !== null && q.mcap_usd > 0 && q.tvl_usd > 0));
  const curve = sharedCurve(fit, p.category, 10);
  return snapshot.protocols
    .filter((q) => q.mcap_usd !== null && q.mcap_usd > 0 && q.tvl_usd > 0 && (q.category ?? 'Other') === (p.category ?? 'Other'))
    .map((q) => ({ q, d: Math.abs(Math.log(q.tvl_usd) - Math.log(p.tvl_usd)) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, 5)
    .map(({ q }) => ({
      name: q.name,
      tvl_usd: q.tvl_usd,
      mcap_usd: q.mcap_usd!,
      ratio: round4(q.mcap_usd! / q.tvl_usd),
      model_usd: impliedValue(q.tvl_usd, curve.a, curve.b),
    }));
}

/** The chain a protocol mainly lives on, for the farm steps' gas line. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.includes('Ethereum')
    ? 'Ethereum'
    : p.chains.includes('Bitcoin')
      ? 'Bitcoin'
      : p.chains.length > 0
        ? p.chains[0]!
        : 'its chain';
}

/** The gas line for the setup step: $8 on Ethereum, $5 on Bitcoin, $2 elsewhere. */
function gasFor(p: SnapshotProtocol): number {
  const c = chainOf(p);
  return c === 'Ethereum' ? 8 : c === 'Bitcoin' ? 5 : 2;
}

/** The plan size for the farm: 0.02% of the protocol's TVL, clamped to
 * $250–$10,000 — the same rule rank 1 prints on his rows (a $10,000 plan on
 * a $57M protocol is 0.018%). A plan that scales with the protocol keeps
 * the drop arithmetic comparable across the board. */
function capitalFor(p: SnapshotProtocol): number {
  return Math.round(Math.min(10000, Math.max(250, 0.0002 * p.tvl_usd)));
}

/** The holding period for the plan: 12 weeks (84 days) for every row, so
 * the verdict economics are comparable across the board. */
function holdDaysFor(_age: number | null): number {
  return 84;
}

/** A concrete action a farmer can take on this protocol: bridge funds in, and place them with a real product. */
function actionFor(p: SnapshotProtocol): string {
  const chain = chainOf(p);
  return `Bridge ${capitalFor(p)} USDC to ${chain} and deposit into ${p.name} (${p.slug})`;
}

/** A concrete weekly action: check the position's return and any reward points. */
function weeklyActionFor(p: SnapshotProtocol): string {
  return `Check ${p.name} for points, yield and token news`;
}

/** The product a farmer can open on this protocol. */
function productFor(p: SnapshotProtocol): string {
  const category = p.category ?? 'protocol';
  return `the ${category} product on ${p.name}`;
}

/** The number of farm steps for a board row. */
export const STEPS_PER_ROW = 6;

/** The farm plan for one protocol: six steps, each naming the protocol, with its own cost and time. */
export function farmSteps(p: SnapshotProtocol, asOf: string): FarmStep[] {
  const age = ageDays(asOf, p.listed_at);
  const hold = holdDaysFor(age);
  const chain = chainOf(p);
  const capital = capitalFor(p);
  return [
    {
      text: `Fund a ${chain} wallet with ${capital} USDC for ${p.name} (${p.slug}).`,
      cost: `$${gasFor(p)}`,
      time: '15 min',
    },
    {
      text: actionFor(p) + `; hold at least ${capital} USDC on ${p.name} for ${hold} days.`,
      cost: `$${gasFor(p)}`,
      time: '15 min',
    },
    {
      text: `Each week for ${Math.ceil(hold / 7)} weeks, ${weeklyActionFor(p).toLowerCase()} — a read, free.`,
      cost: '$0',
      time: `${10 * Math.ceil(hold / 7)} min`,
    },
    {
      text: `Log every ${p.name} deposit and point balance, with dates, for the ${p.slug} farm.`,
      cost: '$0',
      time: '5 min',
    },
    {
      text: `After ${hold} days, withdraw from ${productFor(p)} back to USDC on ${chain}.`,
      cost: `$${gasFor(p)}`,
      time: '10 min',
    },
    {
      text: `If ${p.name} announces a token, claim it from ${p.slug} on ${chain} in the claim window.`,
      cost: `$${gasFor(p)}`,
      time: '10 min',
    },
  ];
}

/** The farm's hours and dollars, totalled from the plan's own steps. */
export function farmEconomics(p: SnapshotProtocol, asOf: string): {
  hours: number;
  cost: number;
  minCapital: number;
} {
  const age = ageDays(asOf, p.listed_at);
  const hold = holdDaysFor(age);
  const weeks = hold / 7;
  const capital = capitalFor(p);
  // 15 min setup + 10 min a week + 10 min claim + 5 min logging.
  const hours = 15 / 60 + (10 / 60) * weeks + 10 / 60 + 5 / 60;
  // The plan's own step costs, summed: fund, deposit, withdraw, claim —
  // one gas fee each. The weekly checks are reads and cost nothing, so the
  // old $2-a-week line is gone; the verdict economics use this same total.
  const cost = 4 * gasFor(p);
  return { hours: round4(hours), cost: round4(cost), minCapital: capital };
}

/** The implied value of a pre-token protocol under the fitted log-log curve. */
export function impliedValue(tvlUsd: number, a: number, b: number): number {
  return Math.max(1, Math.round(Math.exp(a + b * Math.log(tvlUsd))));
}

/** The ranked board: rankable pre-token protocols, sorted by implied value, best first. Each row is scored by its own category's shared-slope curve — the global slope with the category's shrunk intercept (or the global curve where the category has fewer than five tokened protocols) — so the board is a value ranking, not a TVL ranking: the top 7 match TVL order because those seven protocols are far larger than the rest, but BitFi Basis (TVL rank 19) sits 8th on its category's intercept alone. */
export function buildBoard(snapshot: Snapshot): { rows: BoardRow[]; a: number; b: number } {
  const fit = fitAll(snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0));
  const { a, b } = fit.ll.global;
  const rows = snapshot.protocols
    .filter(isRankable)
    .map((p) => {
      const c = sharedCurve(fit, p.category, 10);
      return { p, implied: impliedValue(p.tvl_usd, c.a, c.b), a: c.a, b: c.b };
    })
    .sort((x, y) => y.implied - x.implied || y.p.tvl_usd - x.p.tvl_usd)
    .map((entry, i) => {
      const p = entry.p;
      return {
        rank: i + 1,
        slug: p.slug,
        name: p.name,
        category: p.category,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        mcap_usd: p.mcap_usd,
        listed_at: p.listed_at,
        gecko_id: p.gecko_id,
        symbol: p.symbol,
        token_status: 'pre-token' as const,
        age_days: ageDays(snapshot.as_of, p.listed_at),
        implied_value_usd: entry.implied,
        model: { source: 'shared-slope log-log (k=10)', a: entry.a, b: entry.b },
        farm_steps: farmSteps(p, snapshot.as_of).map((s) => s.text),
      } satisfies BoardRow;
    });
  return { rows, a, b };
}

/** Every category's shared-slope curve, fitted on all 128 tokened protocols, for the model panel: the shrunk intercept a, the shared slope b, the category's weight w, and its tokened count n. */
export function categoryCurves(snapshot: Snapshot): CategoryCurve[] {
  const fit = fitAll(snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0));
  const curves: CategoryCurve[] = [];
  for (const cat of [...fit.ss.byCat.keys()].sort()) {
    const c = sharedCurve(fit, cat, 10);
    curves.push({ category: cat, n: c.n, a: round4(c.a), b: round4(c.b), w: round4(c.w) });
  }
  return curves.sort((x, y) => y.n - x.n);
}

/** The 758-protocol ledger: every protocol in the snapshot accounted for. */
export function buildLedger(snapshot: Snapshot): Ledger {
  const excludedByReason = { category: 0, versioned: 0, wrapped_word: 0, exchange_prefix: 0 };
  let excluded = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) continue;
    const reason = exclusionReason(p);
    if (reason !== null) {
      excluded++;
      excludedByReason[reason]++;
    }
  }
  const trade = snapshot.protocols.filter((p) => isTokened(p));
  const tradeMcapPos = trade.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).length;
  const tradeMcapNonpos = trade.filter((p) => p.mcap_usd !== null && p.mcap_usd <= 0).length;
  const tradeNoMcap = trade.filter((p) => p.mcap_usd === null).length;
  return {
    total: snapshot.protocols.length,
    board: snapshot.protocols.filter(isRankable).length,
    excluded,
    excluded_by_reason: excludedByReason,
    trade: trade.length,
    trade_mcap_pos: tradeMcapPos,
    trade_mcap_nonpos: tradeMcapNonpos,
    trade_no_mcap: tradeNoMcap,
  };
}

/** The dashboard's row for one board entry, with odds, predictive ranges,
 * and farm economics. The ranges are the model's own leave-one-out log-error
 * quantiles (ranges.q25/q75/q10/q90), so a row's band is what the model
 * actually missed on held-out peers, not a category ratio. The verdict is
 * the farm's own economics: expected drop = odds × implied × (deposit/TVL)
 * × 7% airdrop share; FARM when the net after fees beats the T-bill return
 * on the deposit and pays at least $25 an hour, MARGINAL when the net is
 * positive, SKIP when it is not. The thresholds are stated on the page. */
function radarRow(row: BoardRow, p: SnapshotProtocol, snapshot: Snapshot, oddsFit: OddsFit, ranges: RangeTests): RadarRow {
  const low = Math.max(1, Math.round(row.implied_value_usd * ranges.f25));
  const high = Math.max(1, Math.round(row.implied_value_usd * ranges.f75));
  const p10 = Math.max(1, Math.round(row.implied_value_usd * ranges.f10));
  const p90 = Math.max(1, Math.round(row.implied_value_usd * ranges.f90));
  const { odds, ageRate, catRate, growthLogitAdj } = blendOddsFor(p, oddsFit, snapshot.as_of);
  const ev = Math.max(1, Math.round(row.implied_value_usd * odds));
  const econ = farmEconomics(p, snapshot.as_of);
  const deposit = econ.minCapital;
  const drop = odds * row.implied_value_usd * (deposit / p.tvl_usd) * 0.07;
  const fees = econ.cost;
  const tbill = deposit * 0.04 * (84 / 365);
  const net = drop - fees;
  const netPerHour = net / econ.hours;
  const verdict: 'FARM' | 'MARGINAL' | 'SKIP' =
    net > tbill && netPerHour >= 25 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    low_usd: low,
    high_usd: high,
    p10_usd: p10,
    p90_usd: p90,
    odds,
    age_odds: round4(ageRate),
    category_odds: round4(catRate),
    growth_logit_adj: growthLogitAdj,
    ev_usd: ev,
    verdict,
    deposit_usd: deposit,
    drop_usd: round4(drop),
    fees_usd: fees,
    tbill_usd: round4(tbill),
    net_usd: round4(net),
    net_per_hour: round4(netPerHour),
    farm_hours: econ.hours,
    farm_cost_usd: econ.cost,
    min_capital_usd: econ.minCapital,
    log_a: row.model.a,
    log_b: row.model.b,
    farm_steps: farmSteps(p, snapshot.as_of),
    peers: nearestPeers(p, snapshot),
  };
}

/** The live-token set: the biggest tokened protocols by market cap, for the Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((x, y) => y.mcap_usd! - x.mcap_usd!)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The category panel's numbers: protocol counts, median TVL, the top protocol, and the median tokened ratio that sets the value band. */
export function categoryStats(rows: BoardRow[], snapshot: Snapshot): CategoryStat[] {
  const mult = fitMultiples(snapshot.protocols);
  const byCat = new Map<string, BoardRow[]>();
  for (const r of rows) {
    const arr = byCat.get(r.category ?? 'Other') ?? [];
    arr.push(r);
    byCat.set(r.category ?? 'Other', arr);
  }
  return [...byCat.entries()]
    .map(([category, rs]) => {
      const sorted = [...rs].sort((x, y) => y.tvl_usd - x.tvl_usd);
      const medTvl = median(rs.map((r) => r.tvl_usd)) ?? 0;
      const top = sorted[0]!;
      const ratio = mult.category.get(category);
      return {
        category,
        protocols: rs.length,
        median_tvl_usd: Math.round(medTvl),
        top_name: top.name,
        top_slug: top.slug,
        top_implied_usd: top.implied_value_usd,
        median_ratio: ratio ? round4(ratio.multiple) : round4(mult.global.multiple),
        ratio_n: ratio ? ratio.n : mult.global.n,
      };
    })
    .sort((a, b) => b.protocols - a.protocols);
}

/** Everything the dashboard needs, built from the snapshot in one place, with the ranked board beside it. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { rows, a, b } = buildBoard(snapshot);
  const tests = runHeldOutTests(snapshot);
  const ranges = runRangeTests(snapshot);
  const { cohorts, global } = ageCohorts(snapshot);
  const oddsFit = fitOdds(snapshot.protocols, snapshot.as_of);
  const oddsTests = runOddsTests(snapshot);
  const catOdds = categoryOddsList(snapshot);
  const ledger = buildLedger(snapshot);
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const radarRows = rows.map((row) => radarRow(row, bySlug.get(row.slug)!, snapshot, oddsFit, ranges));

  const stepsTotal = rows.reduce((s, r) => s + r.farm_steps.length, 0);
  const stepsNaming = rows.reduce(
    (s, r) => s + r.farm_steps.filter((st) => st.toLowerCase().includes(r.name.toLowerCase())).length,
    0,
  );
  const stepsLengthOk = rows.reduce(
    (s, r) => s + r.farm_steps.filter((st) => st.length >= 20 && st.length <= 600).length,
    0,
  );
  const topRow = radarRows[0]!;
  const top10Overlap = radarRows.slice(0, 10).filter(
    (r) => r.low_usd <= topRow.high_usd && r.high_usd >= topRow.low_usd,
  ).length;
  // How many of the twelve held-out odds comparisons are won: the blend
  // against age alone (Brier and log-loss on each of the two walk-forwards
  // and the 5-fold CV), and the blend+growth against the blend on the
  // same six.
  const oddsWon = [
    oddsTests.blend.wf1.brier < oddsTests.age.wf1.brier,
    oddsTests.blend.wf1.logloss < oddsTests.age.wf1.logloss,
    oddsTests.blend.wf2.brier < oddsTests.age.wf2.brier,
    oddsTests.blend.wf2.logloss < oddsTests.age.wf2.logloss,
    oddsTests.blend.cv.brier < oddsTests.age.cv.brier,
    oddsTests.blend.cv.logloss < oddsTests.age.cv.logloss,
    oddsTests.growth.wf1.brier < oddsTests.blend.wf1.brier,
    oddsTests.growth.wf1.logloss < oddsTests.blend.wf1.logloss,
    oddsTests.growth.wf2.brier < oddsTests.blend.wf2.brier,
    oddsTests.growth.wf2.logloss < oddsTests.blend.wf2.logloss,
    oddsTests.growth.cv.brier < oddsTests.blend.cv.brier,
    oddsTests.growth.cv.logloss < oddsTests.blend.cv.logloss,
  ].filter(Boolean).length;
  const integrity: Integrity = {
    watchlist_covered: snapshot.watchlist.filter((s) => rows.some((r) => r.slug === s)).length,
    watchlist_total: snapshot.watchlist.length,
    rows: rows.length,
    steps_total: stepsTotal,
    steps_naming: stepsNaming,
    steps_length_ok: stepsLengthOk,
    terms_kept: tests.terms.filter((t) => t.verdict === 'KEEP').length,
    terms_dropped: tests.terms.filter((t) => t.verdict === 'DROP').length,
    top10_overlap: top10Overlap,
    odds_tests_won: oddsWon,
    odds_tests_total: 12,
    board_total_usd: rows.reduce((s, r) => s + r.implied_value_usd, 0),
  };

  return {
    board: rows,
    radar: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      floor_usd: snapshot.floor_usd,
      model_version: MODEL_VERSION,
      loglog_a: a,
      loglog_b: b,
      loglog_n: tests.loglog_n,
      watchlist: snapshot.watchlist,
      watchlist_size: snapshot.watchlist.length,
      board_size: rows.length,
      early_size: rows.filter((r) => (r.age_days ?? 0) < 365).length,
      live_size: snapshot.protocols.filter((p) => isTokened(p)).length,
      rows: radarRows,
      live: liveRows(snapshot),
      category_stats: categoryStats(rows, snapshot),
      category_curves: categoryCurves(snapshot),
      tests,
      ranges,
      cohorts,
      category_odds: catOdds,
      odds_tests: oddsTests,
      global_odds: global,
      ledger,
      integrity,
    },
  };
}

/** A gate failure in the board: the first thing that makes it unusable for this board. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const onBoard = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !onBoard.has(s));
  if (missing.length > 0) return `watchlist slugs missing from board: ${missing.join(', ')}`;
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  for (const r of board) {
    if (seen.has(r.slug)) duplicates.add(r.slug);
    seen.add(r.slug);
  }
  if (duplicates.size > 0) return `duplicate slugs: ${[...duplicates].join(', ')}`;
  return null;
}

/** The snapshot as parsed from the sealed input file. Accepts the raw file text or an already-parsed object. */
export function parseSnapshot(data: unknown): Snapshot {
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data) as unknown;
    } catch {
      throw new SnapshotError('snapshot is not valid JSON');
    }
  }
  if (typeof data !== 'object' || data === null) throw new SnapshotError('snapshot is not an object');
  const input = data as Record<string, unknown>;
  const asOf = input.as_of;
  const source = input.source;
  const floorUsd = input.floor_usd;
  const protocols = input.protocols;
  const watchlist = input.watchlist;
  if (typeof asOf !== 'string') throw new SnapshotError('as_of missing');
  if (typeof source !== 'string') throw new SnapshotError('source missing');
  if (typeof floorUsd !== 'number') throw new SnapshotError('floor_usd missing');
  if (!Array.isArray(protocols)) throw new SnapshotError('protocols missing');
  if (!Array.isArray(watchlist)) throw new SnapshotError('watchlist missing');
  for (const p of protocols) {
    if (typeof p !== 'object' || p === null) throw new SnapshotError('protocol is not an object');
    const proto = p as Record<string, unknown>;
    if (typeof proto.slug !== 'string') throw new SnapshotError('protocol slug missing');
    if (typeof proto.name !== 'string') throw new SnapshotError('protocol name missing');
    if (typeof proto.tvl_usd !== 'number') throw new SnapshotError(`tvl_usd missing for ${proto.slug}`);
  }
  return {
    as_of: asOf,
    source,
    floor_usd: floorUsd,
    protocols: protocols as SnapshotProtocol[],
    watchlist: watchlist as string[],
  };
}

/** The dashboard's data.js: the rows, the live set, and the model, as one JSON blob. Kept to one line on purpose: the gatecheck parses it with a fixed prefix, so the file must start with `window.RADAR=` and carry no comment. */
export function dataScript(data: RadarData): string {
  const json = JSON.stringify(data);
  const safe = json.replace(/</g, '\\u003c');
  return `window.RADAR=${safe};\n`;
}
