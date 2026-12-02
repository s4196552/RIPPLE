import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { companyOf, dayDate, disclosureLag, isLate, DISCLOSURE_LIMIT_DAYS } from '@/lib/filing';
import { pct } from '@/lib/format';
import { relativeTime, spokenTime } from '@/lib/time';
import { logoUrl } from '@/providers/logos';
import { describe } from '@/providers/registry';
import type { Signal } from '@/providers/types';
import { glyph } from '../icons';
import { makeStyles, useTheme } from '../ThemeProvider';
import { font, radius, space, type } from '../theme';
import { actorAvatar } from '../subjectAvatar';
import { Avatar } from './Avatar';
import { Glyph } from './Glyph';
import { TonePill } from './TonePill';

/** Rows shown before "Show all". */
const PREVIEW = 5;

interface Props {
  /** One member's trades on one day, newest first; see `groupFilers`. */
  signals: Signal[];
  onPress: (signal: Signal) => void;
  onPressActor?: (signal: Signal) => void;
}

/** The value every signal shares, or null when they differ. */
function shared<T>(signals: readonly Signal[], read: (s: Signal) => T): T | null {
  const first = read(signals[0]!);
  return signals.every((s) => read(s) === first) ? first : null;
}

/**
 * Several Congress trades by one member on one day, as one card: the member
 * once, then a row per trade. Each row opens its own filing, as a single
 * trade's card does.
 *
 * The avatar, each row and "Show all" are sibling Pressables, never nested:
 * nesting renders a <button> inside a <button> on web.
 */
export function FilerTradesCard({ signals, onPress, onPressActor }: Props) {
  const c = useTheme();
  const styles = useStyles();
  const [showAll, setShowAll] = useState(false);
  const head = signals[0]!;
  const source = describe(head.source);
  const name = head.trade?.traderName || head.actor.displayName;
  const subtitle = head.trade?.traderTitle ?? head.actor.subtitle;

  // Said once for the card when every trade shares it, as a PTR's usually do.
  const traded = shared(signals, (s) => s.trade?.tradedAt ?? null);
  const lag = shared(signals, (s) => disclosureLag(s));
  const late = signals.filter((s) => isLate(s)).length;
  const facts = [
    `${signals.length} trades`,
    traded != null ? `traded ${dayDate(traded)}` : null,
    lag == null
      ? null
      : lag > DISCLOSURE_LIMIT_DAYS
        ? `filed ${lag} days later, ${lag - DISCLOSURE_LIMIT_DAYS} past the ${DISCLOSURE_LIMIT_DAYS}-day limit`
        : `filed ${lag} of ${DISCLOSURE_LIMIT_DAYS} days later`,
  ].filter(Boolean) as string[];

  const rows = showAll ? signals : signals.slice(0, PREVIEW);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Pressable
          onPress={() => onPressActor?.(head)}
          disabled={!onPressActor}
          hitSlop={space.xs}
          accessibilityRole="button"
          accessibilityLabel={`View all signals from ${head.actor.displayName}`}
        >
          <Avatar {...actorAvatar(head.source, head.actor.handle, head.actor.avatarUrl)} name={name} />
        </Pressable>
        <View
          style={styles.headText}
          accessible
          accessibilityLabel={`${source.label}, ${spokenTime(head.timestamp)}. ${name}${subtitle ? `, ${subtitle}` : ''}. ${facts.join(', ')}.${late > 0 ? ` ${late} filed late.` : ''}`}
        >
          <View style={styles.kicker}>
            <Glyph glyph={glyph(source.icon)} size={13} color={c.textSubtle} />
            <Text style={styles.kickerText} numberOfLines={1}>
              {source.label}
            </Text>
            <View style={styles.spacer} />
            <Text style={styles.time}>{relativeTime(head.timestamp)}</Text>
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          <Text style={styles.facts}>
            {facts.join(' · ')}
            {late > 0 ? <Text style={styles.late}>{` · ${late} filed late`}</Text> : null}
          </Text>
        </View>
      </View>

      <View style={styles.rows}>
        {rows.map((s) => (
          <TradeRow key={s.id} signal={s} onPress={onPress} />
        ))}
      </View>

      {signals.length > PREVIEW && (
        <Pressable
          onPress={() => setShowAll((v) => !v)}
          style={styles.more}
          hitSlop={space.sm}
          accessibilityRole="button"
          accessibilityState={{ expanded: showAll }}
          accessibilityLabel={showAll ? 'Show fewer trades' : `Show all ${signals.length} trades`}
        >
          <Text style={styles.moreText}>{showAll ? 'Show fewer' : `Show all ${signals.length} trades`}</Text>
        </Pressable>
      )}
    </View>
  );
}

function TradeRow({ signal, onPress }: { signal: Signal; onPress: (signal: Signal) => void }) {
  const styles = useStyles();
  const ticker = signal.ticker!;
  const company = companyOf(signal);
  const sell = signal.trade?.action === 'sell';
  const amount = signal.trade?.amountLabel;
  const move = signal.reaction?.changePct;

  return (
    <Pressable
      onPress={() => onPress(signal)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={
        `${sell ? 'Sold' : 'Bought'} ${ticker}${company ? `, ${company}` : ''}` +
        `${amount ? `, ${amount}` : ''}` +
        `${move != null ? `, ${pct(move)} since filing` : ''}` +
        `${isLate(signal) ? ', filed late' : ''}.`
      }
      accessibilityHint="Opens the original filing"
    >
      <Avatar uri={logoUrl(ticker)} name={ticker} size={28} square logo />
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          <Text style={styles.ticker}>{ticker}</Text>
          {company ? <Text style={styles.company}>{`  ${company}`}</Text> : null}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {[sell ? '▼ Sell' : '▲ Buy', amount].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {move != null ? (
        <TonePill tone={move > 0 ? 'up' : move < 0 ? 'down' : 'neutral'} label={pct(move)} />
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  // The same card as `SignalCard`, so a group sits in the feed as one of them.
  card: {
    marginHorizontal: space.lg,
    marginBottom: space.sm,
    paddingHorizontal: 14,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.surface,
    gap: space.sm,
  },
  head: {
    flexDirection: 'row',
    gap: space.md,
  },
  headText: {
    flex: 1,
    gap: 3,
  },
  kicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  kickerText: {
    ...type.eyebrow,
    textTransform: 'uppercase',
    color: c.textSubtle,
    flexShrink: 1,
  },
  spacer: {
    flex: 1,
    minWidth: space.sm,
  },
  time: {
    ...type.caption,
    fontFamily: font.medium,
    color: c.textSubtle,
  },
  name: {
    ...type.heading,
    color: c.text,
  },
  subtitle: {
    ...type.label,
    fontFamily: font.medium,
    color: c.textSubtle,
  },
  facts: {
    ...type.caption,
    color: c.textMuted,
  },
  // Words in ink, as everywhere small text carries a warning; the count says it.
  late: {
    ...type.caption,
    fontFamily: font.semibold,
    color: c.text,
  },
  rows: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    minHeight: 48,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  rowPressed: {
    backgroundColor: c.surfaceAlt,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowTitle: {
    flexShrink: 1,
  },
  ticker: {
    ...type.heading,
    fontSize: 14,
    color: c.text,
  },
  company: {
    ...type.label,
    color: c.textMuted,
  },
  rowSub: {
    ...type.caption,
    color: c.textSubtle,
  },
  more: {
    alignSelf: 'flex-start',
    paddingVertical: space.xs,
  },
  moreText: {
    ...type.label,
    color: c.text,
    textDecorationLine: 'underline',
  },
}));
