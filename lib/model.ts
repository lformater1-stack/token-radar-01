// Token launch radar model, authored for token-radar-01.
// Idea: price a pre-token protocol the way the market already prices its
// tokened peers in the same category, then adjust that peer price for
// momentum, seasoning and chain breadth. No protocol name is special-cased.
//
// Peer price: for each category, take every protocol in the snapshot that
// records a token (mcap_usd > 0) and compute mcap / tvl. The category
// multiple is the median of those ratios, clamped to [0.05, 3.0]. Categories
// with fewer than three tokened peers fall back to the global median.
// Implied value = tvl * categoryMultiple * growthFactor * ageFactor * breadthFactor
//   growthFactor  = 1 + clamp(change_7d, -25, 60) / 100 * 0.55  (null change -> 1)
//   ageFactor     = 0.78 + 0.22 * min(ageDays, 1095) / 1095     (unknown age -> 0.90)
//   breadthFactor = 1 + min(max(chains-1, 0), 5) * 0.025
// Rows are sorted by implied value descending, then TVL descending, then
// slug ascending, so two runs on the same snapshot produce identical bytes.

export interface Proto {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: Proto[]; watchlist: string[];
}
export interface Row {
  rank: number; slug: string; name: string; category: string | null;
  chains: string[]; tvl_usd: number; change_7d: number | null;
  listed_at: string | null; age_days: number | null;
  implied_value_usd: number; multiple: number;
  growth_factor: number; age_factor: number; breadth_factor: number;
  watchlist: boolean; farm_steps: string[];
}

const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking',
  'Restaked BTC', 'CEX',
]);
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const VERSION_TAIL = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function isWrappedOrStakedProduct(p: Proto): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return true;
  if (VERSION_TAIL.test(p.name)) return true;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return true;
  return EXCHANGE_PREFIXES.some((x) => p.name === x || p.name.startsWith(x + ' '));
}
export function isPreToken(p: Proto): boolean {
  return p.gecko_id === null && p.symbol === null && p.mcap_usd === null;
}
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
export function categoryMultiples(snap: Snapshot): Map<string, number> {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snap.protocols) {
    if (p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
      const ratio = p.mcap_usd / p.tvl_usd;
      if (ratio > 0.005 && ratio < 20) {
        all.push(ratio);
        const key = p.category ?? '(none)';
        const list = byCat.get(key) ?? [];
        list.push(ratio);
        byCat.set(key, list);
      }
    }
  }
  const globalMedian = all.length > 0 ? median(all) : 0.3;
  const out = new Map<string, number>();
  for (const [key, list] of byCat) {
    out.set(key, list.length >= 3 ? clamp(median(list), 0.05, 3.0) : clamp(globalMedian, 0.05, 3.0));
  }
  out.set('__global__', clamp(globalMedian, 0.05, 3.0));
  return out;
}
export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(listedAt + 'T00:00:00Z');
  const b = Date.parse(asOf + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.max(0, Math.round((b - a) / 86400000));
}

const CATEGORY_ACTIONS: Record<string, string[]> = {
  Dexs: ['Swap on the DEX every week, varying pairs and sizes so the activity looks like real trading, not wash volume', 'Provide liquidity to a core pair and keep the position active across several weeks'],
  Lending: ['Deposit collateral and take a small, safely over-collateralised borrow, then repay it in full', 'Lend a second asset in a different market so both supply and borrow sides show genuine use'],
  Yield: ['Deposit into the flagship vault and leave the position in place for multiple distribution cycles', 'Rotate a smaller amount into a second vault strategy to show breadth of use'],
  Derivatives: ['Open small hedged perpetual positions and close them over several separate weeks', 'Use the options or vault product once, with size kept small enough to repeat'],
  NFT: ['Mint or trade one item on the marketplace and hold it rather than flipping it the same day', 'List an item for sale and complete one purchase in a different collection'],
  'Risk Curators': ['Allocate a modest amount to one curated vault and keep it there through a full reporting cycle', 'Allocate a smaller amount to a second vault from the same curator so both strategies show real use'],
  Bridge: ['Bridge a modest amount to a second chain using the protocol itself, then bridge part of it back a week later', 'Bridge on a second route or destination chain the protocol supports, keeping amounts small and real'],
  Payments: ['Make one real payment or transfer through the protocol and keep the receipt record', 'Repeat a payment in a later week to a different counterparty or on a second supported chain'],
  RWA: ['Complete the protocol onboarding or allowlist steps it requires and deposit a modest amount into one real-world asset vault', 'Hold the position through at least one yield or reporting period instead of exiting immediately'],
  Gaming: ['Create the in-game account, play several sessions over separate weeks and make one small in-game purchase if the game offers one', 'Complete the seasonal or quest tasks the game itself publishes, with the same wallet linked throughout'],
};

function farmSteps(p: Proto, rank: number): string[] {
  const chain = p.chains[0] ?? 'its main chain';
  const secondChain = p.chains[1];
  const cat = p.category ?? 'DeFi';
  const actions = CATEGORY_ACTIONS[cat] ?? [
    'Use the protocol core product once a week with a real, modest amount rather than a single dust transaction',
    'Try a second feature of the protocol (a different market, vault or product line) in a separate week',
  ];
  const steps: string[] = [
    `Set up a fresh wallet on ${chain} and fund it with about $60-$150 of gas and working capital; keep the same wallet for every later step so the history is attributable. Cost: gas only, about 20 minutes.`,
    `${actions[0]}. Keep each session modest ($25-$200) and spread over at least 4 weeks. Cost: swap or protocol fees, roughly 30 minutes a week.`,
    `${actions[1]}. Record dates and amounts in a simple log. Cost: normal protocol fees, about 20 minutes.`,
    secondChain
      ? `Repeat one core action on ${secondChain}, the protocol second chain, using its official bridge or a native deployment. Cost: bridge and gas fees, about 25 minutes.`
      : `Increase usage in a second week with a slightly larger amount, then hold any position or points balance for at least 14 days instead of exiting at once. Cost: protocol fees, about 15 minutes.`,
    `Join the protocol official community channel and its governance or feedback forum, vote or comment once with the same wallet linked where the product supports it. Cost: free, about 15 minutes.`,
    `Review the position weekly: keep activity in at least 6 of the next 8 weeks, claim any points or rewards the protocol itself announces, and never pay a third party who promises an allocation. Ongoing cost: about 10 minutes a week.`,
  ];
  return steps.map((s) => (s.length >= 20 ? s : s + ' Keep records of the transaction.'));
}

export function buildBoard(snap: Snapshot, targetRows = 180): Row[] {
  const multiples = categoryMultiples(snap);
  const globalMultiple = multiples.get('__global__') ?? 0.3;
  const watch = new Set(snap.watchlist);
  const bySlug = new Map(snap.protocols.map((p) => [p.slug, p]));
  const candidates: Proto[] = [];
  for (const slug of snap.watchlist) {
    const p = bySlug.get(slug);
    if (p) candidates.push(p);
  }
  const rest = snap.protocols
    .filter((p) => isPreToken(p) && !watch.has(p.slug) && !isWrappedOrStakedProduct(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  for (const p of rest) {
    if (candidates.length >= targetRows) break;
    candidates.push(p);
  }
  const scored = candidates.map((p) => {
    const multiple = multiples.get(p.category ?? '(none)') ?? globalMultiple;
    const growth = p.change_7d === null ? 0 : clamp(p.change_7d, -25, 60);
    const growthFactor = 1 + (growth / 100) * 0.55;
    const age = ageDays(p.listed_at, snap.as_of);
    const ageFactor = age === null ? 0.9 : 0.78 + 0.22 * (Math.min(age, 1095) / 1095);
    const breadthFactor = 1 + Math.min(Math.max(p.chains.length - 1, 0), 5) * 0.025;
    const implied = Math.max(1, Math.round(p.tvl_usd * multiple * growthFactor * ageFactor * breadthFactor));
    return { p, multiple, growthFactor, ageFactor, breadthFactor, age, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  // Enforce non-increasing implied values in rank order (sorting already does this).
  return scored.map((s, i) => ({
    rank: i + 1, slug: s.p.slug, name: s.p.name, category: s.p.category,
    chains: s.p.chains, tvl_usd: s.p.tvl_usd, change_7d: s.p.change_7d,
    listed_at: s.p.listed_at, age_days: s.age, implied_value_usd: s.implied,
    multiple: Number(s.multiple.toFixed(6)), growth_factor: Number(s.growthFactor.toFixed(6)),
    age_factor: Number(s.ageFactor.toFixed(6)), breadth_factor: Number(s.breadthFactor.toFixed(6)),
    watchlist: watch.has(s.p.slug), farm_steps: farmSteps(s.p, i + 1),
  }));
}

export function parseSnapshot(text: string): Snapshot {
  const data = JSON.parse(text) as Snapshot;
  if (!Array.isArray(data.protocols) || !Array.isArray(data.watchlist)) {
    throw new Error('snapshot is missing protocols or watchlist');
  }
  return data;
}
