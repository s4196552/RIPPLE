import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  DISCLOSURE_LIMIT_DAYS,
  accountLabel,
  companyOf,
  dayDate,
  disclosureLag,
  disclosureAt,
  isLate,
} from '@/lib/filing';
import { pct } from '@/lib/format';
import { logoUrl } from '@/providers/logos';
import type { Signal } from '@/providers/types';
import { makeStyles, useTheme } from '../ThemeProvider';
import { space, type } from '../theme';
import type { Tone } from '../tone';
import { Avatar } from './Avatar';
import { TonePill } from './TonePill';

/**
 * Line icons on the 24 grid at the tab icons' 1.8 stroke: a banknote for the
 * amount, crossing arrows for the trade, a page for the filing, a person for
 * whose account, and a price line for what happened since.
 */
const ICON = {
  amount: 'M3 6.5h18v11H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 9.5v5M18 9.5v5',
  traded: 'M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3',
  filed: 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6',
  late: 'M12 3l9.5 17h-19zM12 10v4.5M12 17.5v.01',
  account: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21c0-4 3.4-7 7.5-7s7.5 3 7.5 7',
  trend: 'M3 17l5-5 4 3 7-7M15 8h4v4',
} as const;

/** Badges the lines already say, so the footer does not say them twice. */
const SAID_IN_LINES = new Set(['BUY', 'SELL', 'LATE FILING']);

/** A Congress card has its own layout when the filing gave it a trade to show. */
export function hasCongressLines(signal: Signal): boolean {
  return signal.source === 'congress' && Boolean(signal.trade) && Boolean(signal.ticker);
}

/** The badges left for the footer once the lines have said the rest. */
export function congressFooterBadges(signal: Signal): string[] {
  // The excess badge (`+2.94pp vs SPY`) is the "vs SPY since filing" line.
  const excessLine = signal.reaction?.excessPct != null;
  return (signal.badges ?? []).filter(
    (badge) => !SAID_IN_LINES.has(badge) && !(excessLine && /pp vs [A-Z.]+$/.test(badge)),
  );
}

function toneOf(value: number): Tone {
  return value > 0 ? 'up' : value < 0 ? 'down' : 'neutral';
}

interface Line {
  key: string;
  icon: string;
  text: string;
  /** Warning lines draw their icon in the warning colour; the words stay ink. */
  warn?: boolean;
  pill?: { tone: Tone; label: string };
}

/**
 * A congressional trade as a stock row and one fact per line (design option C).
 *
 * Replaces the sentence that used to restate the member's name, which the card
 * already shows above it. Every line comes from a field the filing gave; a
 * line whose field is missing is left out rather than guessed.
 */
export function CongressTradeLines({ signal }: { signal: Signal }) {
  const c = useTheme();
  const styles = useStyles();
  const trade = signal.trade!;
  const ticker = signal.ticker!;
  const company = companyOf(signal);
  const sell = trade.action === 'sell';
  const lag = disclosureLag(signal);
  const disclosed = disclosureAt(signal);
  const late = isLate(signal);
  const account = accountLabel(signal);
  const r = signal.reaction;

  const lines: Line[] = [];
  if (trade.amountLabel) lines.push({ key: 'amount', icon: ICON.amount, text: trade.amountLabel });
  if (trade.tradedAt != null) {
    lines.push({ key: 'traded', icon: ICON.traded, text: `Traded ${dayDate(trade.tradedAt)}` });
  }
  if (disclosed !== null) lines.push({
    key: 'filed',
    icon: late ? ICON.late : ICON.filed,
    warn: late,
    text:
      `Filed ${dayDate(disclosed)}` +
      (lag === null
        ? ''
        : late
          ? ` · ${lag} days, ${lag - DISCLOSURE_LIMIT_DAYS} past the ${DISCLOSURE_LIMIT_DAYS}-day limit`
          : ` · ${lag} of ${DISCLOSURE_LIMIT_DAYS} days`),
  });
  if (account) lines.push({ key: 'account', icon: ICON.account, text: account });
  if (r) {
    lines.push({
      key: 'since',
      icon: ICON.trend,
      text: 'since filing',
      pill: { tone: toneOf(r.changePct), label: pct(r.changePct) },
    });
    if (r.excessPct != null) {
      lines.push({
        key: 'excess',
        icon: ICON.trend,
        text: `vs ${r.benchmarkSymbol ?? 'SPY'} since filing`,
        pill: { tone: toneOf(r.excessPct), label: pct(r.excessPct).replace('%', 'pp') },
      });
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.stock}>
        <Avatar uri={logoUrl(ticker)} name={ticker} size={28} square logo />
        <Text style={styles.stockText} numberOfLines={1}>
          <Text style={styles.ticker}>{ticker}</Text>
          {company ? <Text style={styles.company}>{`  ${company}`}</Text> : null}
        </Text>
        <TonePill tone={sell ? 'down' : 'up'} label={sell ? 'Sell' : 'Buy'} variant="tag" />
      </View>

      <View style={styles.lines}>
        {lines.map((line) => (
          <View key={line.key} style={styles.line}>
            <Svg width={16} height={16} viewBox="0 0 24 24" style={styles.icon}>
              <Path
                d={line.icon}
                fill="none"
                stroke={line.warn ? c.warning : c.textSubtle}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            {line.pill ? <TonePill tone={line.pill.tone} label={line.pill.label} /> : null}
            <Text style={styles.lineText}>{line.text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: {
    gap: space.sm + 2,
    marginTop: space.sm,
  },
  // The stock row: a rule above it, so the trade reads as its own block under
  // the person.
  stock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    paddingTop: space.sm + 2,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  stockText: {
    flex: 1,
    minWidth: 0,
  },
  ticker: {
    ...type.heading,
    fontSize: 15,
    color: c.text,
  },
  company: {
    ...type.label,
    color: c.textMuted,
  },
  lines: {
    gap: 6,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
  },
  // Centred on the first line of text: (20 line height − 16 icon) / 2.
  icon: {
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  lineText: {
    ...type.bodyTight,
    color: c.text,
    flexShrink: 1,
  },
}));
