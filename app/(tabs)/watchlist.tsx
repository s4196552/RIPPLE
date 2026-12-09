import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { CURATED_GROUPS, curatedGroup, type CuratedGroup } from '@/groups/curated';
import { partyTag, withoutParty } from '@/lib/filing';
import { OVERLAP_WINDOW_DAYS, fundOverlaps, tradersPhrase } from '@/lib/overlap';
import type { FundMove, SourceId } from '@/providers/types';
import { describe } from '@/providers/registry';
import { derivedTickerSubjects, isPartyHandle } from '@/store/derived';
import { useFeed } from '@/store/feed';
import { groupBySource, subjectKey, useWatchlist, type WatchedSubject } from '@/store/watchlist';
import { Avatar } from '@/ui/components/Avatar';
import { CuratedGroupPanel } from '@/ui/components/CuratedGroupPanel';
import { EmptyState } from '@/ui/components/EmptyState';
import { GroupMembers } from '@/ui/components/GroupMembers';
import { WatchActionsSheet } from '@/ui/components/WatchActionsSheet';
import { subjectAvatar } from '@/ui/subjectAvatar';
import { makeStyles, useTheme } from '@/ui/ThemeProvider';
import { font, radius, space, tapSlop, tint, type } from '@/ui/theme';
import { useTabBarSpace } from '@/ui/components/FloatingTabBar';
import { useHideTabBarOnScroll } from '@/ui/tabBarVisibility';

/** Height of a ticker chip, for padding its tap area out to 44. */
const TICKER_CHIP = 22;

/** Manage screen: everything followed, a card per source, with mute and unfollow. */
export default function WatchlistScreen() {
  const c = useTheme();
  const styles = useStyles();
  // Room for the last row to scroll clear of the floating tab bar.
  const tabSpace = useTabBarSpace();
  // The bar slides away while this list is read.
  const barScroll = useHideTabBarOnScroll();
  const router = useRouter();
  const subjects = useWatchlist((s) => s.subjects);
  const remove = useWatchlist((s) => s.remove);
  const setMute = useWatchlist((s) => s.setMute);
  const signals = useFeed((s) => s.signals);
  /** Group rows the user has opened to see their members. Not persisted. */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [acting, setActing] = useState<WatchedSubject | null>(null);
  const openTicker = (symbol: string) => router.push({ pathname: '/ticker/[symbol]', params: { symbol } });
  const toggleExpanded = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  // Curated groups span sources, so they leave the per-source cards and are
  // drawn once each, under "Other groups".
  //
  // A short watchlist is one card with each row's source named in it: five
  // headers that each said "1 follow" were as much heading as content. Past
  // `GROUP_BY_SOURCE_FROM` follows, grouping earns its place.
  const own = useMemo(() => subjects.filter((s) => !curatedGroup(s.source, s.handle)), [subjects]);
  const flat = own.length < GROUP_BY_SOURCE_FROM;
  const sections = useMemo(() => {
    if (flat) {
      return own.length > 0
        ? [{ source: null, title: null, data: [...own].sort((a, b) => b.addedAt - a.addedAt) }]
        : [];
    }
    const groups = groupBySource(own);
    return [...groups.entries()].map(([source, items]) => ({
      source: source as SourceId | null,
      title: describe(source).label as string | null,
      data: items.sort((a, b) => b.addedAt - a.addedAt),
    }));
  }, [own, flat]);

  const curated = useMemo(
    () =>
      CURATED_GROUPS.flatMap((group) => {
        const parts = group.sources
          .map((src) => subjects.find((s) => s.source === src && curatedGroup(s.source, s.handle) === group))
          .filter((s): s is WatchedSubject => !!s);
        return parts.length > 0 ? [{ group, parts, subject: groupSubject(group, parts) }] : [];
      }),
    [subjects],
  );

  // The design's "cross-source overlap": the tickers a followed party trades
  // most, which the feed is already fetching into Insiders and Stocks. The same
  // derivation the feed uses, so the card names exactly what it fetches.
  const overlap = useMemo(() => {
    const derived = derivedTickerSubjects(subjects, signals, () => false);
    const tickers = [...new Set(derived.map((d) => d.handle))];
    const groups = [...new Set(derived.flatMap((d) => d.via))];
    return tickers.length > 0 ? { tickers, groups } : null;
  }, [subjects, signals]);

  // A followed fund's newest moves that someone in Congress or a company
  // insider also traded lately.
  const fundOverlap = useMemo(() => fundOverlaps(signals), [signals]);

  if (subjects.length === 0) {
    return (
      <View style={styles.screen}>
        <EmptyState
          icon="list-outline"
          title="Nothing on your watchlist"
          body="People, companies, funds and topics you follow will be listed here."
          action={{ label: 'Follow something', icon: 'add', onPress: () => router.push('/add') }}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <SectionList
        {...barScroll}
        sections={sections}
        keyExtractor={(item) => `${item.source}:${item.handle}`}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.content, { paddingBottom: tabSpace }]}
        ListHeaderComponent={
          overlap || fundOverlap.length > 0 ? (
            <View style={styles.headerCards}>
              {overlap ? (
                // Each ticker opens its own page, and "See on Timeline" is a
                // button of its own: siblings, so none sits inside another.
                <View style={styles.overlap}>
                  <View
                    accessible
                    accessibilityLabel={
                      `Cross-source overlap. ${possessive(overlap.groups)} most-traded tickers are in your ` +
                      `Insiders and Stocks: ${overlap.tickers.join(', ')}.`
                    }
                  >
                    <View style={styles.overlapHead}>
                      <Ionicons name="git-merge-outline" size={16} color={c.accent} />
                      <Text style={styles.overlapEyebrow}>Cross-source overlap</Text>
                    </View>
                    <Text style={styles.overlapText}>
                      {possessive(overlap.groups)} most-traded tickers are in your Insiders and Stocks:
                    </Text>
                  </View>
                  <View style={styles.overlapFoot}>
                    {overlap.tickers.map((t) => (
                      <Pressable
                        key={t}
                        onPress={() => openTicker(t)}
                        hitSlop={tapSlop(TICKER_CHIP)}
                        style={({ pressed }) => [styles.tickerButton, pressed && styles.tickerPressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`${t}: price and everyone trading it`}
                      >
                        <Text style={styles.tickerText}>{t}</Text>
                      </Pressable>
                    ))}
                    <View style={styles.flex} />
                    <Pressable
                      onPress={() => router.push('/timeline')}
                      hitSlop={tapSlop(TICKER_CHIP)}
                      style={({ pressed }) => [styles.overlapLinkButton, pressed && styles.tickerPressed]}
                      accessibilityRole="button"
                      accessibilityLabel="See them on Timeline"
                    >
                      <Text style={styles.overlapLink}>See on Timeline</Text>
                      <Ionicons name="chevron-forward" size={14} color={c.accent} />
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {fundOverlap.length > 0 ? (
                // One card, a row per match; the rows are siblings, never
                // nested buttons.
                <View style={styles.overlap}>
                  <View style={styles.overlapHead}>
                    <Ionicons name="git-merge-outline" size={16} color={c.accent} />
                    <Text style={styles.overlapEyebrow}>Funds and the feed</Text>
                  </View>
                  {fundOverlap.slice(0, 3).map((o) => (
                    // The ticker opens the stock, the rest of the row the fund.
                    <View key={`${o.fundHandle}:${o.ticker}`} style={styles.overlapRow}>
                      <Pressable
                        onPress={() => openTicker(o.ticker)}
                        hitSlop={tapSlop(TICKER_CHIP)}
                        style={({ pressed }) => [styles.tickerButton, pressed && styles.tickerPressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`${o.ticker}: price and everyone trading it`}
                      >
                        <Text style={styles.tickerText}>{o.ticker}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/subject/[source]/[handle]',
                            params: { source: 'funds', handle: o.fundHandle },
                          })
                        }
                        style={({ pressed }) => [styles.overlapRowMain, pressed && styles.pressedCard]}
                        accessibilityRole="button"
                        accessibilityLabel={
                          `${o.fund}: ${FUND_KIND_WORD[o.kind]} ${o.ticker}. Also traded by ${tradersPhrase(o.traders)} ` +
                          `in the last ${OVERLAP_WINDOW_DAYS} days. Open the fund.`
                        }
                      >
                        <Text style={styles.overlapRowText}>
                          {o.fund} {FUND_KIND_WORD[o.kind]} it · also traded by {tradersPhrase(o.traders)}
                        </Text>
                        <Ionicons name="chevron-forward" size={14} color={c.accent} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : undefined
        }
        ListFooterComponent={
          curated.length > 0 ? (
            <View>
              <View
                style={styles.sectionHeader}
                accessible
                accessibilityRole="header"
                accessibilityLabel={`Other groups, ${curated.length} followed`}
              >
                <Text style={styles.sectionTitle}>Other groups</Text>
                <Text style={styles.sectionCount}>
                  {curated.length} follow{curated.length === 1 ? '' : 's'}
                </Text>
              </View>
              {curated.map(({ group, parts, subject }, index) => (
                <CuratedRow
                  key={group.id}
                  group={group}
                  parts={parts}
                  subject={subject}
                  first={index === 0}
                  last={index === curated.length - 1}
                  open={expanded.has(`group:${group.id}`)}
                  onToggle={() => toggleExpanded(`group:${group.id}`)}
                  onAct={() => setActing(subject)}
                  // The store reaches every part of the group from any one.
                  onUnmute={() => setMute(parts[0]!.source, parts[0]!.handle, false)}
                />
              ))}
            </View>
          ) : undefined
        }
        renderSectionHeader={({ section }) =>
          section.title === null ? null : (
          // The section's name in words: sources are told apart by name, and
          // the header announces the pair so a screen reader hears what the
          // count is of.
          <View
            style={styles.sectionHeader}
            accessible
            accessibilityRole="header"
            accessibilityLabel={`${section.title}, ${section.data.length} followed`}
          >
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionCount}>
              {section.data.length} follow{section.data.length === 1 ? '' : 's'}
            </Text>
          </View>
          )
        }
        renderItem={({ item, index, section }) => {
          const key = subjectKey(item.source, item.handle);
          const isGroup = isPartyHandle(item.source, item.handle);
          const open = isGroup && expanded.has(key);
          const party = partyTag(item.subtitle);
          const plainSub = party ? withoutParty(item.subtitle) : item.subtitle;
          // With no source headers, each row says its own source.
          const sub = flat ? [describe(item.source).label, plainSub].filter(Boolean).join(' · ') : plainSub;
          const first = index === 0;
          const last = index === section.data.length - 1;
          const until =
            item.muted && item.mutedUntil != null
              ? `until ${new Date(item.mutedUntil).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
              : 'until you unmute';

          // One card per source, drawn row by row: each row carries its share
          // of the border so the list can still recycle rows. Row-navigate and
          // the action buttons are siblings, never nested Pressables — nesting
          // renders a <button> inside a <button> on web.
          return (
            <View style={[styles.card, first && styles.cardFirst, last && styles.cardLast]}>
              <View style={[styles.row, !first && styles.rule]}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/subject/[source]/[handle]',
                      params: { source: item.source, handle: item.handle },
                    })
                  }
                  style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    `${item.displayName}${item.subtitle ? `, ${item.subtitle}` : ''}` +
                    `${item.muted ? `, muted ${until}` : ''}. View their filings.`
                  }
                >
                  <View style={item.muted && styles.dim}>
                    <Avatar
                      {...subjectAvatar(item.source, item.handle, item.avatarUrl)}
                      name={item.displayName}
                      size={36}
                    />
                  </View>
                  <View style={styles.rowBody}>
                    <View style={styles.nameLine}>
                      <Text style={[styles.rowName, item.muted && styles.mutedName]} numberOfLines={1}>
                        {item.displayName}
                      </Text>
                      {party ? (
                        <View style={styles.party}>
                          <Text style={styles.partyText}>{party}</Text>
                        </View>
                      ) : null}
                    </View>
                    {item.muted ? (
                      <View style={styles.nameLine}>
                        <View style={styles.mutedTag}>
                          <Text style={styles.mutedTagText}>MUTED</Text>
                        </View>
                        <Text style={styles.rowSubtitle} numberOfLines={1}>
                          {until}
                        </Text>
                      </View>
                    ) : sub ? (
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {sub}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>

                {isGroup && (
                  <Pressable
                    onPress={() => toggleExpanded(key)}
                    style={styles.action}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    accessibilityLabel={open ? `Hide ${item.displayName} members` : `Show ${item.displayName} members`}
                  >
                    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
                  </Pressable>
                )}

                {item.muted ? (
                  <Pressable
                    onPress={() => setMute(item.source, item.handle, false)}
                    style={styles.action}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: true }}
                    aria-checked
                    accessibilityLabel={`Unmute ${item.displayName}`}
                  >
                    <Ionicons name="notifications-off" size={20} color={c.accent} />
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => setActing(item)}
                    style={styles.action}
                    accessibilityRole="button"
                    accessibilityLabel={`Mute ${item.displayName}`}
                    accessibilityHint="Choose how long"
                  >
                    <Ionicons name="notifications-outline" size={20} color={c.textMuted} />
                  </Pressable>
                )}

                <Pressable
                  onPress={() => setActing(item)}
                  style={styles.action}
                  accessibilityRole="button"
                  accessibilityLabel={`Unfollow ${item.displayName}`}
                >
                  <Ionicons name="remove-circle-outline" size={20} color={c.textMuted} />
                </Pressable>
              </View>
              {open && <GroupMembers group={item} />}
            </View>
          );
        }}
      />

      <WatchActionsSheet
        subject={acting}
        onClose={() => setActing(null)}
        onSaveMute={(until) => {
          if (acting) setMute(acting.source, acting.handle, until);
          setActing(null);
        }}
        onUnfollow={() => {
          if (acting) remove(acting.source, acting.handle);
          setActing(null);
        }}
      />
    </View>
  );
}

/**
 * The group as one subject, for the mute-and-unfollow sheet: its name, the
 * sources it spans, and muted only when every part is.
 */
function groupSubject(group: CuratedGroup, parts: readonly WatchedSubject[]): WatchedSubject {
  const first = parts[0]!;
  const muted = parts.every((p) => p.muted);
  return {
    ...first,
    displayName: group.label,
    subtitle: parts.map((p) => describe(p.source).label).join(' · '),
    muted,
    mutedUntil: muted ? first.mutedUntil : null,
  };
}

/**
 * One curated group's row: the group's name and the sources it spans, opening
 * to its members part by part. Its parts are muted and unfollowed together.
 */
function CuratedRow({
  group,
  parts,
  subject,
  first,
  last,
  open,
  onToggle,
  onAct,
  onUnmute,
}: {
  group: CuratedGroup;
  parts: readonly WatchedSubject[];
  /** The group as one subject, from `groupSubject`: whether it is muted, and the sources it spans. */
  subject: WatchedSubject;
  first: boolean;
  last: boolean;
  open: boolean;
  onToggle: () => void;
  onAct: () => void;
  onUnmute: () => void;
}) {
  const c = useTheme();
  const styles = useStyles();
  const head = parts[0]!;
  const { muted } = subject;
  const spans = subject.subtitle;

  return (
    <View style={[styles.card, first && styles.cardFirst, last && styles.cardLast]}>
      <View style={[styles.row, !first && styles.rule]}>
        <Pressable
          onPress={onToggle}
          style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${group.label}: ${group.blurb}. Across ${spans}${muted ? ', muted' : ''}.`}
          accessibilityHint={open ? 'Hides who is in it' : 'Shows who is in it'}
        >
          <View style={muted && styles.dim}>
            <Avatar {...subjectAvatar(head.source, head.handle, null)} name={group.label} size={36} />
          </View>
          <View style={styles.rowBody}>
            <Text style={[styles.rowName, muted && styles.mutedName]} numberOfLines={1}>
              {group.label}
            </Text>
            {muted ? (
              <View style={styles.nameLine}>
                <View style={styles.mutedTag}>
                  <Text style={styles.mutedTagText}>MUTED</Text>
                </View>
                <Text style={styles.rowSubtitle} numberOfLines={1}>
                  {spans}
                </Text>
              </View>
            ) : (
              <Text style={styles.rowSubtitle} numberOfLines={1}>
                {spans}
              </Text>
            )}
          </View>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
        </Pressable>

        {muted ? (
          <Pressable
            onPress={onUnmute}
            style={styles.action}
            accessibilityRole="switch"
            accessibilityState={{ checked: true }}
            aria-checked
            accessibilityLabel={`Unmute ${group.label}`}
          >
            <Ionicons name="notifications-off" size={20} color={c.accent} />
          </Pressable>
        ) : (
          <Pressable
            onPress={onAct}
            style={styles.action}
            accessibilityRole="button"
            accessibilityLabel={`Mute ${group.label}`}
            accessibilityHint="Choose how long"
          >
            <Ionicons name="notifications-outline" size={20} color={c.textMuted} />
          </Pressable>
        )}

        <Pressable
          onPress={onAct}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={`Unfollow ${group.label}`}
        >
          <Ionicons name="remove-circle-outline" size={20} color={c.textMuted} />
        </Pressable>
      </View>
      {open && <CuratedGroupPanel parts={parts} />}
    </View>
  );
}

/** Follows it takes before the watchlist is grouped by source. */
const GROUP_BY_SOURCE_FROM = 8;

const FUND_KIND_WORD: Record<FundMove['kind'], string> = {
  new: 'opened',
  added: 'added to',
  trimmed: 'trimmed',
  exited: 'exited',
  unchanged: 'held',
};

/** "Republicans’", "Republicans’ and Democrats’". */
function possessive(names: readonly string[]): string {
  const owned = names.map((n) => (n.endsWith('s') ? `${n}’` : `${n}’s`));
  return owned.length > 1 ? `${owned.slice(0, -1).join(', ')} and ${owned[owned.length - 1]}` : (owned[0] ?? '');
}

const useStyles = makeStyles((c) => ({
  screen: {
    flex: 1,
    backgroundColor: c.bg,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: 10,
    paddingBottom: space.xxl,
  },
  flex: {
    flex: 1,
  },
  overlap: {
    borderRadius: radius.lg,
    paddingVertical: space.md,
    paddingHorizontal: 14,
    backgroundColor: tint(c.accent, 0.16),
  },
  pressedCard: {
    opacity: 0.85,
  },
  headerCards: {
    gap: space.sm,
  },
  overlapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    marginTop: 4,
  },
  overlapRowText: {
    ...type.label,
    fontFamily: font.regular,
    color: c.text,
    flex: 1,
  },
  overlapHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  overlapEyebrow: {
    ...type.eyebrow,
    fontFamily: font.bold,
    textTransform: 'uppercase',
    color: c.text,
  },
  overlapText: {
    ...type.body,
    color: c.text,
    marginTop: 6,
    marginBottom: space.sm,
  },
  overlapFoot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  overlapRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    alignSelf: 'stretch',
  },
  // A ticker chip that opens the stock's page.
  tickerButton: {
    height: TICKER_CHIP,
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  tickerPressed: {
    backgroundColor: c.surfaceAlt,
  },
  tickerText: {
    ...type.mono,
    color: c.text,
  },
  overlapLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: TICKER_CHIP,
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  overlapLink: {
    ...type.label,
    color: c.text,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.lg,
    paddingBottom: space.sm,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    ...type.caption,
    fontFamily: font.semibold,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: c.textSubtle,
  },
  sectionCount: {
    ...type.caption,
    fontFamily: font.medium,
    color: c.textSubtle,
  },
  card: {
    backgroundColor: c.surface,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    overflow: 'hidden',
  },
  cardFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  cardLast: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 60,
    paddingRight: space.xs,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingLeft: 14,
    alignSelf: 'stretch',
  },
  pressed: {
    backgroundColor: c.surfaceAlt,
  },
  dim: {
    opacity: 0.7,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    ...type.body,
    lineHeight: 20,
    fontFamily: font.semibold,
    color: c.text,
    flexShrink: 1,
  },
  mutedName: {
    color: c.textMuted,
  },
  party: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: c.border,
  },
  partyText: {
    ...type.tag,
    color: c.textMuted,
  },
  rowSubtitle: {
    ...type.caption,
    color: c.textSubtle,
    flexShrink: 1,
  },
  mutedTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: c.surfaceAlt,
  },
  mutedTagText: {
    ...type.tag,
    color: c.textMuted,
  },
  /** A real 44pt square, so neighbouring actions never share a tap region. */
  action: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
