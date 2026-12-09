import type { Signal, SourceId, TradeDetail } from '@/providers/types';

/**
 * The trades table and the holdings roll-up.
 *
 * Two views over signals that carry a `trade`: a row per disclosed transaction,
 * and an aggregate per asset. Only `import type`, so both are unit-tested with
 * no React and no network.
 */

export type AssetType = 'Stock' | 'ETF' | 'Crypto';

/** Suffix Yahoo uses for crypto pairs, which is how they arrive here. */
const CRYPTO_SUFFIX = /-(USD|USDT|EUR|GBP)$/i;

/**
 * Well-known ETFs. Deliberately a short list rather than a guess: there is no
 * reliable way to tell an ETF from a common stock by ticker shape, so anything
 * unrecognised is reported as a stock rather than mislabelled.
 */
const KNOWN_ETFS = new Set([
  'SPY', 'QQQ', 'IWM', 'DIA', 'VOO', 'VTI', 'VEA', 'VWO', 'AGG', 'BND',
  'GLD', 'SLV', 'XLF', 'XLE', 'XLK', 'XLV', 'ARKK', 'TLT', 'HYG', 'EEM',
]);

/**
 * Exchange-traded funds that hold crypto: the spot bitcoin and ether funds,
 * and the futures ones before them.
 *
 * Coins themselves almost never reach a disclosure with a ticker — a House
 * report lists them by name, with no symbol to price — so for the people this
 * app follows, crypto exposure mostly arrives as one of these. They are still
 * ETFs (the type says so), but they belong with crypto when holdings are split.
 */
const CRYPTO_FUNDS = new Set([
  'IBIT', 'FBTC', 'GBTC', 'BTC', 'BITB', 'ARKB', 'HODL', 'BTCO', 'BRRR', 'EZBC', 'BTCW',
  'ETHA', 'ETHE', 'ETH', 'FETH', 'ETHW', 'CETH', 'EZET', 'QETH', 'ETHV',
  'BITO', 'BTF', 'XBTF', 'BITX', 'EETH',
]);

export function assetType(ticker: string): AssetType {
  const symbol = ticker.trim().toUpperCase();
  if (CRYPTO_SUFFIX.test(symbol)) return 'Crypto';
  if (KNOWN_ETFS.has(symbol) || CRYPTO_FUNDS.has(symbol)) return 'ETF';
  return 'Stock';
}

/** Which of the two holdings lists an asset belongs on. */
export type HoldingClass = 'stocks' | 'crypto';

/** Coins and crypto funds are crypto; stocks and every other ETF are stocks. */
export function holdingClass(ticker: string): HoldingClass {
  const symbol = ticker.trim().toUpperCase();
  return CRYPTO_SUFFIX.test(symbol) || CRYPTO_FUNDS.has(symbol) ? 'crypto' : 'stocks';
}

/**
 * How the timing looks with hindsight.
 *
 * Judged on what the price did *after* the trade became public, which is what
 * "sold high" means in plain speech: a sale ahead of a fall was well timed, a
 * sale ahead of a rise left money on the table.
 *
 * This is hindsight, not skill, and certainly not prediction — it says what
 * happened next, nothing about what happens next.
 */
export type TradeQuality = 'sold-high' | 'sold-early' | 'bought-low' | 'bought-early' | 'flat';

/**
 * Moves smaller than this are called flat.
 *
 * Without a dead band almost nothing is ever "flat" — a 0.2% drift would be
 * reported as shrewd timing, which is noise wearing a verdict.
 */
export const FLAT_THRESHOLD_PCT = 2;

export function classifyQuality(
  action: TradeDetail['action'],
  changePct: number,
  flatThreshold: number = FLAT_THRESHOLD_PCT,
): TradeQuality {
  if (!Number.isFinite(changePct) || Math.abs(changePct) < flatThreshold) return 'flat';

  if (action === 'sell') {
    // Price fell after the sale: they got out above where it went.
    return changePct < 0 ? 'sold-high' : 'sold-early';
  }
  // Price rose after the purchase: they got in below where it went.
  return changePct > 0 ? 'bought-low' : 'bought-early';
}

const QUALITY_LABELS: Record<TradeQuality, string> = {
  'sold-high': 'Sold high',
  'sold-early': 'Sold early',
  'bought-low': 'Bought low',
  'bought-early': 'Bought early',
  flat: 'Flat',
};

export function qualityLabel(quality: TradeQuality): string {
  return QUALITY_LABELS[quality];
}

/** Green for well-timed, red for poorly-timed, neutral for flat. */
export function qualityTone(quality: TradeQuality): 'up' | 'down' | 'neutral' {
  if (quality === 'sold-high' || quality === 'bought-low') return 'up';
  if (quality === 'sold-early' || quality === 'bought-early') return 'down';
  return 'neutral';
}

export interface TradeRow {
  signal: Signal;
  source: SourceId;
  trade: TradeDetail;
  ticker: string;
  assetType: AssetType;
  timestamp: number;
  /** Null when no price data was available for this ticker. */
  changePct: number | null;
  /** Null unless a benchmark covered the same window. */
  excessPct: number | null;
  /** Null when there is no return to judge. */
  quality: TradeQuality | null;
  url: string;
}

/**
 * Congressional trade reports that carry no line items.
 *
 * The keyless House Clerk index says a member filed a periodic transaction
 * report, not what it contains — ticker, amount and direction exist only in the
 * PDF. `toTradeRows` rightly skips these, since a table row of dashes says
 * nothing; but skipping them outright left a party follower's Trades tab empty
 * while their feed was full of disclosures. They are listed on their own, for
 * what they are: a filing, with a link to read it.
 */
export function toFilingRows(signals: readonly Signal[]): Signal[] {
  return signals.filter((s) => s.source === 'congress' && !(s.trade && s.ticker));
}

/**
 * Signals that are actually trades, newest first.
 *
 * A signal without a `trade` (an executive order, a price move, a bare
 * disclosure with no ticker) has no row here — the table's columns would all be
 * empty, and a row of dashes is worse than an absent row.
 */
export function toTradeRows(signals: readonly Signal[]): TradeRow[] {
  const rows: TradeRow[] = [];

  for (const signal of signals) {
    if (!signal.trade || !signal.ticker) continue;

    const changePct = signal.reaction?.changePct ?? null;

    rows.push({
      signal,
      source: signal.source,
      trade: signal.trade,
      ticker: signal.ticker.toUpperCase(),
      assetType: assetType(signal.ticker),
      timestamp: signal.timestamp,
      changePct,
      excessPct: signal.reaction?.excessPct ?? null,
      // No verdict on a movement nobody chose: a vesting schedule has no
      // timing to judge, and "Sold early" on a tax withholding is nonsense.
      quality:
        changePct === null || !signal.trade.discretionary
          ? null
          : classifyQuality(signal.trade.action, changePct),
      url: signal.url,
    });
  }

  return rows.sort((a, b) => b.timestamp - a.timestamp || a.ticker.localeCompare(b.ticker));
}

export interface AssetHolding {
  ticker: string;
  assetName: string;
  assetType: AssetType;
  /** Deliberate purchases only — grants and exercises are counted separately. */
  buys: number;
  /** Deliberate sales only. */
  sells: number;
  /** buys - sells: positive means net accumulation across disclosures. */
  net: number;
  /**
   * Movements that were not decisions: grants, option exercises, tax
   * withholding. Kept apart from `buys`/`sells` so a vesting schedule can never
   * be read as seven insiders buying the stock.
   */
  awarded: number;
  /** Distinct people who traded it — a crowd, not one busy filer. */
  traders: number;
  /** Most recent disclosure touching this asset. */
  lastTradedAt: number;
}

/**
 * Assets ranked by how many distinct people disclosed trading them.
 *
 * ── What this is, and is not ────────────────────────────────────────────────
 * This aggregates *disclosed transactions*, not positions. It cannot tell you
 * what anyone currently holds: periodic transaction reports record trades, and
 * the holdings themselves live in the annual disclosure, which this app does
 * not read. An asset bought and later sold still appears here.
 *
 * Ranked by distinct traders rather than filing count, so one prolific filer
 * cannot manufacture the appearance of consensus — the same reasoning as
 * `clusterBuyers`.
 * ────────────────────────────────────────────────────────────────────────────
 */
export function topAssets(rows: readonly TradeRow[], limit = 10): AssetHolding[] {
  const byTicker = new Map<string, AssetHolding & { traderSet: Set<string> }>();

  for (const row of rows) {
    const existing = byTicker.get(row.ticker);
    const entry =
      existing ??
      {
        ticker: row.ticker,
        assetName: row.trade.assetName || row.ticker,
        assetType: row.assetType,
        buys: 0,
        sells: 0,
        net: 0,
        awarded: 0,
        traders: 0,
        lastTradedAt: 0,
        traderSet: new Set<string>(),
      };

    if (!row.trade.discretionary) entry.awarded++;
    else if (row.trade.action === 'buy') entry.buys++;
    else entry.sells++;
    entry.net = entry.buys - entry.sells;
    entry.traderSet.add(row.trade.traderName.trim().toLowerCase());
    entry.traders = entry.traderSet.size;
    entry.lastTradedAt = Math.max(entry.lastTradedAt, row.timestamp);

    if (!existing) byTicker.set(row.ticker, entry);
  }

  return [...byTicker.values()]
    .map(({ traderSet: _traderSet, ...holding }) => holding)
    .sort(
      (a, b) =>
        b.traders - a.traders ||
        b.buys + b.sells - (a.buys + a.sells) ||
        b.lastTradedAt - a.lastTradedAt ||
        a.ticker.localeCompare(b.ticker),
    )
    .slice(0, limit);
}

/**
 * `topAssets`, split into stocks and crypto, each ranked on its own.
 *
 * Ranked together, crypto would rarely make a top ten: far fewer people
 * disclose it. Apart, each list answers its own question.
 */
export function topAssetsByClass(
  rows: readonly TradeRow[],
  limit = 10,
): Record<HoldingClass, AssetHolding[]> {
  return {
    stocks: topAssets(rows.filter((r) => holdingClass(r.ticker) === 'stocks'), limit),
    crypto: topAssets(rows.filter((r) => holdingClass(r.ticker) === 'crypto'), limit),
  };
}

/** Window inside which trades of the same asset count as one cluster. */
export const CLUSTER_DAYS = 30;

export interface TradeCluster {
  ticker: string;
  assetName: string;
  assetType: AssetType;
  side: 'buy' | 'sell';
  /** Display names of the distinct people in the cluster, latest first. */
  traders: string[];
  /** Deliberate trades inside the window, which can exceed `traders.length`. */
  trades: number;
  /** First and last disclosure inside the window. */
  start: number;
  end: number;
}

/**
 * Assets that several different people bought — or sold — within
 * `windowDays` of each other.
 *
 * ── What this is, and is not ────────────────────────────────────────────────
 * The same descriptive count as `clusterBuyers`, widened to every source the
 * Trades tab shows and to sales: a fact about disclosure activity, nothing
 * about what the price does next. Counts people, not filings, so one busy
 * filer is never a crowd. Grants, exercises and withholding are left out —
 * seven insiders vesting on the same schedule is a calendar, not a cluster.
 *
 * Each asset and side gets its single largest window (latest on a tie), so a
 * name bought steadily all year shows once rather than once a month.
 * ────────────────────────────────────────────────────────────────────────────
 */
export function tradeClusters(
  rows: readonly TradeRow[],
  windowDays: number = CLUSTER_DAYS,
  limit = 10,
): TradeCluster[] {
  const span = windowDays * 86_400_000;
  const groups = new Map<string, TradeRow[]>();

  for (const row of rows) {
    if (!row.trade.discretionary) continue;
    const key = `${row.ticker}|${row.trade.action}`;
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }

  const clusters: TradeCluster[] = [];

  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.timestamp - b.timestamp);
    let best: { from: number; to: number; people: number } | null = null;

    // Two pointers: `to` is the window's newest trade, `from` its oldest.
    let from = 0;
    const counts = new Map<string, number>();
    for (let to = 0; to < sorted.length; to++) {
      const id = personKey(sorted[to]!);
      counts.set(id, (counts.get(id) ?? 0) + 1);
      while (sorted[to]!.timestamp - sorted[from]!.timestamp > span) {
        const old = personKey(sorted[from]!);
        const n = (counts.get(old) ?? 1) - 1;
        if (n === 0) counts.delete(old);
        else counts.set(old, n);
        from++;
      }
      // `>=` so a tie goes to the later window, which is the newer news.
      if (!best || counts.size >= best.people) best = { from, to, people: counts.size };
    }

    if (!best || best.people < 2) continue;

    const window = sorted.slice(best.from, best.to + 1);
    const traders: string[] = [];
    const seen = new Set<string>();
    for (const row of [...window].reverse()) {
      const id = personKey(row);
      if (seen.has(id)) continue;
      seen.add(id);
      traders.push(row.trade.traderName.trim());
    }

    const first = window[0]!;
    const last = window[window.length - 1]!;
    clusters.push({
      ticker: first.ticker,
      assetName: last.trade.assetName || first.ticker,
      assetType: first.assetType,
      side: first.trade.action,
      traders,
      trades: window.length,
      start: first.timestamp,
      end: last.timestamp,
    });
  }

  return clusters
    .sort(
      (a, b) =>
        b.traders.length - a.traders.length ||
        b.end - a.end ||
        a.ticker.localeCompare(b.ticker) ||
        a.side.localeCompare(b.side),
    )
    .slice(0, limit);
}

function personKey(row: TradeRow): string {
  return row.trade.traderName.trim().toLowerCase();
}

/** `Nancy Pelosi, Ro Khanna and 2 others` — names stay short on a 375px card. */
export function clusterPeople(traders: readonly string[], shown = 2): string {
  if (traders.length <= shown + 1) {
    return traders.length <= 1
      ? (traders[0] ?? '')
      : `${traders.slice(0, -1).join(', ')} and ${traders[traders.length - 1]}`;
  }
  const rest = traders.length - shown;
  return `${traders.slice(0, shown).join(', ')} and ${rest} others`;
}

/**
 * `4 bought · 1 sold · 7 awarded` — the activity behind a holding row.
 *
 * Awards are named as awards rather than folded into "bought", because they
 * are the opposite of a signal: shares arriving on a schedule the recipient
 * did not choose.
 */
export function holdingSummary(holding: AssetHolding): string {
  const parts: string[] = [];
  if (holding.buys > 0) parts.push(`${holding.buys} bought`);
  if (holding.sells > 0) parts.push(`${holding.sells} sold`);
  if (holding.awarded > 0) parts.push(`${holding.awarded} awarded`);
  return parts.join(' · ') || 'no activity';
}
