// Token Radar model, fitted from the sealed snapshot itself (radar-3-loglog).
//
// v2 replaces v1's flat per-category median multiples with a per-category
// log-log regression: log(mcap) = a + b * log(TVL), fitted by OLS over the
// snapshot's tokened protocols (log-ratio winsorised at the 2nd and 98th
// percentiles, the same winsorisation v1 used). Categories with fewer than
// 5 tokened observations fall back to the global regression. No protocol
// name is ever special-cased: the same function scores every row.
//
// Two guards keep the regression honest:
//   - Slope clamped to [0, 1] with the intercept refit at the clamped
//     slope. The unconstrained Dexs slope (1.73, n=11) and Lending slope
//     (1.47, n=15) would imply token values of 6-36x TVL for large
//     protocols — an artifact of a handful of noisy points, not a
//     valuation. A slope of 1 is a constant multiple (the geometric mean
//     of the category's ratios); a slope below 1 means the multiple
//     declines with size, which is what the snapshot shows everywhere
//     else (global slope 0.55 over n=128).
//   - Effective multiple clamped to [0.03, 1.00], as in v1, so no implied
//     value ever exceeds the protocol's TVL.
//
// Chain factor: the snapshot was also asked whether protocols live on more
// chains earn a premium. The slope of the regression residual on
// log(chain count) is k = 0.0010 with R^2 = 0.000 over n=128 — no premium
// at all. The factor is kept in the formula with its fitted slope (it
// evaluates to 1.00-1.01 for every chain count) rather than an invented
// number, so the model says what the data says: chains do not price.
//
//   implied = round( tvl_usd x multiple(category, tvl_usd)
//                    x chain_factor(chains)
//                    x (1 + clamp(change_7d, -60, 120) / 100 x 0.5)
//                    x (0.6 + min(age_days, 1095) / 1095 x 0.4) )
//   multiple(category, tvl) = clamp(exp(a + (b - 1) * ln(tvl)), 0.03, 1.00)
//   chain_factor = min(1.01, exp(0.0010 * ln(max(1, chain_count))))
//   age_days unknown (no listed_at) uses 365 days.
//
// Fitted values (full table and method are in the build notes):
//   Lending a=-1.7464 b=1.0000 (raw 1.4654 clamped) n=15
//   Dexs a=-0.9377 b=1.0000 (raw 1.7343 clamped) n=11
//   Liquid Staking a=4.8629 b=0.5830 n=9 | Yield a=2.6279 b=0.7397 n=9
//   CEX a=6.0471 b=0.6011 n=9 | RWA a=9.2043 b=0.4082 n=9
//   Canonical Bridge a=6.4638 b=0.5950 n=8 | Basis Trading a=7.7797 b=0.5360 n=7
//   Bridge a=3.0436 b=0.7428 n=6 | Global a=6.4481 b=0.5512 n=128
//   (Yield is n=9 here, not v1's 10: three Yield protocols record a market
//   cap of exactly 0 and one records -1, so no logarithm exists for them;
//   a log fit can only use the 128 protocols with a positive market cap.)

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

/** One log-log regression: log(mcap) = a + b * log(TVL). */
export interface Regression {
  a: number;
  b: number;
  n: number;
}

/** Fitted regression constants: per-category log-log fits from the snapshot's tokened protocols. */
export interface ModelConstants {
  /** Per-category regression, used only where the category has >= 5 observations. */
  category_regressions: Record<string, Regression>;
  /** Global regression across all 128 tokened protocols with a positive market cap. */
  global_regression: Regression;
  /** Fitted slope of the regression residual on log(chain count); ~0 in this snapshot. */
  chain_slope: number;
  /** Cap on the chain factor. */
  chain_cap: number;
  /** Minimum tokened observations for a category regression to be used. */
  min_category_observations: number;
  /** Clamp on the effective multiple (predicted market cap / TVL). */
  multiple_floor: number;
  multiple_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  category_regressions: {
    Lending: { a: -1.7464, b: 1.0, n: 15 },
    Dexs: { a: -0.9377, b: 1.0, n: 11 },
    'Liquid Staking': { a: 4.8629, b: 0.583, n: 9 },
    Yield: { a: 2.6279, b: 0.7397, n: 9 },
    CEX: { a: 6.0471, b: 0.6011, n: 9 },
    RWA: { a: 9.2043, b: 0.4082, n: 9 },
    'Canonical Bridge': { a: 6.4638, b: 0.595, n: 8 },
    'Basis Trading': { a: 7.7797, b: 0.536, n: 7 },
    Bridge: { a: 3.0436, b: 0.7428, n: 6 },
  },
  global_regression: { a: 6.4481, b: 0.5512, n: 128 },
  chain_slope: 0.001,
  chain_cap: 1.01,
  min_category_observations: 5,
  multiple_floor: 0.03,
  multiple_cap: 1.0,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** Categories with enough tokened observations to trust their fitted regression. */
export const FITTED_CATEGORIES: Record<string, number> = {
  Lending: 15,
  Dexs: 11,
  'Liquid Staking': 9,
  Yield: 9,
  CEX: 9,
  RWA: 9,
  'Canonical Bridge': 8,
  'Basis Trading': 7,
  Bridge: 6,
};

export const MODEL_VERSION = 'radar-3-loglog';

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
    multiple: number;
    multiple_source: string;
    regression_a: number;
    regression_b: number;
    chain_multiplier: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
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
  multiple: number;
  multiple_source: string;
  regression_a: number;
  regression_b: number;
  chain_multiplier: number;
  growth_multiplier: number;
  maturity_multiplier: number;
}

/** One category's summary for the dashboard's category panel. */
export interface CategoryStat {
  category: string;
  protocols: number;
  median_tvl_usd: number;
  top_name: string;
  top_slug: string;
  top_implied_usd: number;
  regression_a: number;
  regression_b: number;
  regression_n: number;
  multiple_at_median_tvl: number;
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

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  category_stats: CategoryStat[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The regression for a protocol's category, and where it came from. */
export function regressionFor(category: string | null, model: ModelConstants): { regression: Regression; source: string } {
  if (category !== null) {
    const fitted = model.category_regressions[category];
    const n = FITTED_CATEGORIES[category];
    if (fitted !== undefined && n !== undefined && n >= model.min_category_observations) {
      return { regression: fitted, source: `log-log ${category} fit (n=${n})` };
    }
  }
  return { regression: model.global_regression, source: 'global log-log fit (n=128)' };
}

/** The effective multiple a regression gives at one TVL, clamped to [floor, cap]. */
export function multipleAt(regression: Regression, tvlUsd: number, model: ModelConstants): number {
  const raw = Math.exp(regression.a + (regression.b - 1) * Math.log(Math.max(1, tvlUsd)));
  return Math.min(model.multiple_cap, Math.max(model.multiple_floor, raw));
}

/** The chain factor: the fitted residual slope on log(chain count), capped. */
export function chainMultiplier(chains: string[], model: ModelConstants): number {
  return Math.min(model.chain_cap, Math.exp(model.chain_slope * Math.log(Math.max(1, chains.length))));
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; multiple: number; source: string; regressionA: number; regressionB: number; chainMult: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const { regression, source } = regressionFor(protocol.category, model);
  const multiple = multipleAt(regression, protocol.tvl_usd, model);
  const chainMult = chainMultiplier(protocol.chains, model);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const base = protocol.tvl_usd * multiple;
  const implied = Math.max(1, Math.round(base * chainMult * growthMult * maturityMult));
  return { implied, multiple, source, regressionA: regression.a, regressionB: regression.b, chainMult, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** Whole-word wrapped / staked / staking markers in a protocol name. */
const WRAPPED_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b/i;
/** Exchange names a wrapped product's name begins with. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
/** Categories that are wrapped, staked or bridged products, not launches still to come. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped,
 * staked or bridged product of a token that already trades. This is the same
 * exclusion the house's watchlist rule uses, applied to the whole board, so a
 * wrapped token such as WBTC can never top the ranking.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, including the
  // ones above the floor the watchlist's rule left out. No TVL cap, no
  // hand-picked list: rankability is a function of the snapshot record alone.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      multiple: round4(s.multiple),
      multiple_source: s.source,
      regression_a: s.regressionA,
      regression_b: s.regressionB,
      chain_multiplier: round4(s.chainMult),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** Gas for a first transaction on the protocol's main chain. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return 'about $8 of gas';
  if (chain === 'Bitcoin') return 'about $5 of gas';
  return 'about $2 of gas';
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('basis')) return `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and hold the position.`;
  if (c.includes('dex') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('yield')) return `Deposit $${capital} of USDC into ${name}'s highest-yield vault on ${chain} and keep the shares.`;
  if (c.includes('rwa')) return `Mint $${capital} of the yield-bearing asset through ${name} on ${chain} and hold it.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged trade.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('chain')) return `Bridge $${capital} of USDC to ${chain} and use it in ${name}'s native app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The qualifying weekly action for the protocol's category. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return 'a supply top-up, a borrow or a repayment';
  if (c.includes('dex') || c.includes('yield')) return 'a swap, a liquidity add or a vault deposit';
  if (c.includes('curator') || c.includes('allocator')) return 'a vault deposit, a rebalance or a vote';
  if (c.includes('perpetual') || c.includes('derivative')) return 'one small trade or a funding payment';
  if (c.includes('prediction')) return 'one market position';
  if (c.includes('rwa')) return 'a mint, a top-up or a claim';
  return 'a deposit, a swap or a vote';
}

/** The protocol's own product, in one phrase, for the first step. */
function productFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('curator') || c.includes('allocator')) return 'its vaults';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'its lending markets';
  if (c.includes('basis')) return 'its basis vault';
  if (c.includes('dex') || c.includes('leveraged farm')) return 'its pools';
  if (c.includes('yield')) return 'its yield vaults';
  if (c.includes('rwa')) return 'its tokenised assets';
  if (c.includes('perpetual') || c.includes('derivative')) return 'its trading markets';
  if (c.includes('prediction')) return 'its prediction markets';
  if (c.includes('insurance')) return 'its cover policies';
  if (c.includes('chain')) return 'its native app';
  if (c.includes('staking') || c.includes('restak')) return 'its staking';
  if (c.includes('stable')) return 'its stable asset';
  return 'its app';
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * Every step names the protocol itself: the first checks the protocol's own
 * site for its own program, the second works its own product on its own
 * chain, and the rest track the position, the claim and the log for that
 * protocol. The plan is derived from the protocol's own record (name,
 * category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  return [
    {
      text: `Start on ${p.name}'s own site on ${chain} and check ${productFor(p)} for a points, rewards or early-user program — confirm the program is live before you deposit anything.`,
      cost: 'nothing to check',
      time: '10 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and ${gas}`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week on ${p.name}, such as ${weeklyActionFor(p)}, so the wallet shows repeat use.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the ${p.name} position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page from its own site and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every ${p.name} transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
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

/** One category's summary for the dashboard panel, from the finished board. */
export function categoryStats(board: BoardRow[], model: ModelConstants = MODEL): CategoryStat[] {
  const groups = new Map<string, BoardRow[]>();
  for (const row of board) {
    const key = row.category ?? 'Other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const stats: CategoryStat[] = [];
  for (const [category, rows] of groups) {
    const { regression } = regressionFor(category, model);
    const tvls = rows.map((r) => r.tvl_usd).sort((a, b) => a - b);
    const medianTvl = tvls.length % 2 === 1
      ? tvls[(tvls.length - 1) / 2]!
      : (tvls[tvls.length / 2 - 1]! + tvls[tvls.length / 2]!) / 2;
    const top = rows[0]!;
    stats.push({
      category,
      protocols: rows.length,
      median_tvl_usd: Math.round(medianTvl),
      top_name: top.name,
      top_slug: top.slug,
      top_implied_usd: top.implied_value_usd,
      regression_a: regression.a,
      regression_b: regression.b,
      regression_n: regression.n,
      multiple_at_median_tvl: round4(multipleAt(regression, medianTvl, model)),
    });
  }
  stats.sort((a, b) => b.top_implied_usd - a.top_implied_usd);
  return stats;
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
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
    multiple: row.model.multiple,
    multiple_source: row.model.multiple_source,
    regression_a: row.model.regression_a,
    regression_b: row.model.regression_b,
    chain_multiplier: row.model.chain_multiplier,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist: snapshot.watchlist,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    category_stats: categoryStats(board, model),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
