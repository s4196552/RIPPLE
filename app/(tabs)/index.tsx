import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  SectionList,
  Text,
  View,
} from 'react-native';
import { refreshFeed } from '@/hooks/useFeedSync';
import { describe } from '@/providers/registry';
import { isStarterFeed } from '@/store/defaults';
import { dayHeadline, dayLabel, daySummary, groupByDay, type DigestDay } from '@/lib/digest';
import { groupFilers, type FeedItem } from '@/lib/feedItems';
import { relativeTime } from '@/lib/time';
import type { Signal, SourceId } from '@/providers/types';
import { countBySource, useFeed, visibleSignals } from '@/store/feed';
import { useWatchlist } from '@/store/watchlist';
import { EmptyState } from '@/ui/components/EmptyState';
import { FilerTradesCard } from '@/ui/components/FilerTradesCard';
import { FilterChips } from '@/ui/components/FilterChips';
import { SignalCard } from '@/ui/components/SignalCard';
import { makeStyles, useTheme } from '@/ui/ThemeProvider';
import { font, radius, shadow, space, tapSlop, type } from '@/ui/theme';
import { openLink } from '@/lib/feedback';
import { useTabBarSpace } from '@/ui/components/FloatingTabBar';
import { useHideTabBarOnScroll } from '@/ui/tabBarVisibility';

/** One day of the feed, in the shape `SectionList` wants. */
interface DigestSection {
  day: DigestDay;
  /** The day's cards: one per signal, or one per member with several trades. */
  data: FeedItem[];
}

/**
 * Home — the unified signal feed, grouped by day.
 *
 * Everything on screen comes from one already-merged, already-sorted array in
 * the feed store. This screen's only jobs are filtering, grouping, presentation
 * and navigation — the order of the stream is never changed here.
 */
export default function FeedScreen() {
  const c = useTheme();
  const styles = useStyles();
  // Room for the last row to scroll clear of the floating tab bar.
  const tabSpace = useTabBarSpace();
  // The bar slides away while this list is read.
  const barScroll = useHideTabBarOnScroll();
  const router = useRouter();
  // The sync itself is mounted by the tabs layout so every tab has data; this
  // screen only needs a handle for pull-to-refresh.
  const refresh = refreshFeed;

  const signals = useFeed((s) => s.signals);
  const loading = useFeed((s) => s.loading);
  const refreshing = useFeed((s) => s.refreshing);
  const lastUpdated = useFeed((s) => s.lastUpdated);
  const errors = useFeed((s) => s.errors);
  const newSincePeek = useFeed((s) => s.newSincePeek);
  const clearNewCount = useFeed((s) => s.clearNewCount);

  const subjects = useWatchlist((s) => s.subjects);
  const hidden = useWatchlist((s) => s.hiddenSources);
  const setHiddenSources = useWatchlist((s) => s.setHiddenSources);
  // Waits for the persisted feed as well, so a relaunch never flashes "nothing
  // to show" in the moment before the stored signals arrive.
  const hydrated = useWatchlist((s) => s.hydrated) && useFeed((s) => s.hydrated);

  const [errorsDismissed, setErrorsDismissed] = useState(false);
  const listRef = useRef<SectionList<FeedItem, DigestSection>>(null);

  const shown = useMemo(
    () => visibleSignals(signals, hidden, subjects),
    [signals, hidden, subjects],
  );

  // Counts reflect everything loaded, so a hidden chip still shows what it holds.
  const counts = useMemo(() => countBySource(signals), [signals]);

  // Grouping happens after filtering, so a day whose only signals are from a
  // hidden source disappears with them rather than leaving an empty header.
  const sections = useMemo<DigestSection[]>(
    () => groupByDay(shown).map((day) => ({ day, data: groupFilers(day.signals) })),
    [shown],
  );

  // Polling brings signals in without any user action, so announce it rather
  // than relying on the pill being seen.
  useEffect(() => {
    if (newSincePeek > 0) {
      AccessibilityInfo.announceForAccessibility(
        `${newSincePeek} new signal${newSincePeek === 1 ? '' : 's'} available`,
      );
    }
  }, [newSincePeek]);

  const openSignal = useCallback(async (signal: Signal) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    await openLink(signal.url, signal.actor.displayName);
  }, []);

  const openActor = useCallback(
    (signal: Signal) => {
      router.push({
        pathname: '/subject/[source]/[handle]',
        params: { source: signal.source, handle: signal.actor.handle },
      });
    },
    [router],
  );

  const scrollToTop = useCallback(() => {
    // Not `scrollToLocation`: that targets the first *item*, which leaves the
    // day header it belongs to scrolled off the top. The scroll responder goes
    // to the actual origin.
    listRef.current?.getScrollResponder()?.scrollTo({ y: 0, animated: true });
    clearNewCount();
  }, [clearNewCount]);

  if (!hydrated) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }

  /*
   * No early return for an empty watchlist.
   *
   * An empty watchlist used to mean an empty screen behind a button, which asks
   * a new user to take on faith that following something produces anything.
   * `useFeedSync` substitutes the starter set instead, so there are real
   * filings here on a fresh install — and the line under the header says so,
   * because a starter feed is only defensible if it is labelled as one. It is
   * a line rather than a banner with its own Follow: the header's Follow is
   * right above it, and the feed is what the first screen is for.
   */
  const starter = isStarterFeed(subjects);
  const showErrors = errors.length > 0 && !errorsDismissed;

  return (
    <View style={styles.container}>
      {starter || lastUpdated || subjects.length > 0 ? (
        <Text
          style={styles.meta}
          numberOfLines={2}
          accessibilityLiveRegion="polite"
          accessibilityLabel={
            starter
              ? `Starter feed: sample subjects from each public source, not a watchlist of your own.${lastUpdated ? ` Updated ${relativeTime(lastUpdated)} ago.` : ''}`
              : undefined
          }
        >
          {[
            starter ? 'Starter feed: a sample from each source' : null,
            lastUpdated ? `${starter ? 'updated' : 'Updated'} ${relativeTime(lastUpdated)} ago` : null,
            starter ? null : `${subjects.length} follow${subjects.length === 1 ? '' : 's'}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}

      <FilterChips hidden={hidden} onChange={setHiddenSources} counts={counts} />

      {/* A quiet line, not a banner: it says what failed and offers the one
          useful thing to do, and goes away with the failure. */}
      {showErrors && (
        <View style={styles.errorLine} accessibilityLiveRegion="polite">
          <Ionicons name="warning-outline" size={13} color={c.warning} />
          <Text style={styles.errorText} numberOfLines={1}>
            {errors.length === 1
              ? `Couldn't refresh ${errors[0]!.handle}`
              : `Couldn't refresh ${errors.length} follows`}
            {' · showing saved'}
          </Text>
          <Pressable
            onPress={() => void refresh()}
            hitSlop={tapSlop(24)}
            accessibilityRole="button"
            accessibilityLabel={errors.length === 1 ? `Retry ${errors[0]!.handle}` : `Retry ${errors.length} follows`}
          >
            <Text style={styles.errorAction}>Retry</Text>
          </Pressable>
          <Pressable
            onPress={() => setErrorsDismissed(true)}
            hitSlop={tapSlop(24)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
          >
            <Ionicons name="close" size={14} color={c.textSubtle} />
          </Pressable>
        </View>
      )}

      {/* The list and its floating overlays share a stacking context so the
          pill sits over the list rather than over the filter chips, which is
          where an absolute offset from the screen root put it. */}
      <View style={styles.listArea}>
        {loading && signals.length === 0 ? (
          <View style={styles.centered}>
            <ActivityIndicator color={c.accent} />
            <Text style={styles.loadingText}>Pulling filings…</Text>
          </View>
        ) : (
          <SectionList
            {...barScroll}
            ref={listRef}
            sections={sections}
            keyExtractor={(item) => item.key}
            renderItem={({ item }) =>
              item.kind === 'filer' ? (
                <FilerTradesCard signals={item.signals} onPress={openSignal} onPressActor={openActor} />
              ) : (
                <SignalCard signal={item.signal} onPress={openSignal} onPressActor={openActor} />
              )
            }
            renderSectionHeader={({ section }) => <DigestHeader day={section.day} />}
            // A sticky header would cover the card it belongs to on a short day.
            stickySectionHeadersEnabled={false}
            contentContainerStyle={[styles.listContent, { paddingBottom: tabSpace }]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setErrorsDismissed(false);
                  void refresh();
                }}
                tintColor={c.textMuted}
                colors={[c.accent]}
                progressBackgroundColor={c.surface}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon="funnel-outline"
                title="Nothing to show"
                body={
                  hidden.length > 0
                    ? 'Nothing from this source yet. Tap All to see everything.'
                    : 'No signals yet from the subjects you follow. Pull down to refresh.'
                }
              />
            }
            initialNumToRender={10}
            maxToRenderPerBatch={8}
            windowSize={11}
            removeClippedSubviews={Platform.OS === 'android'}
          />
        )}

        {newSincePeek > 0 && (
          <Pressable
            style={({ pressed }) => [styles.newPill, pressed && styles.pressedLift]}
            onPress={scrollToTop}
            accessibilityRole="button"
            accessibilityLabel={`${newSincePeek} new signal${newSincePeek === 1 ? '' : 's'}. Double tap to scroll to top.`}
            accessibilityLiveRegion="polite"
          >
            <Ionicons name="arrow-up" size={13} color={c.onAccent} />
            <Text style={styles.newPillText}>
              {newSincePeek} new signal{newSincePeek === 1 ? '' : 's'}
            </Text>
          </Pressable>
        )}

      </View>
    </View>
  );
}

/**
 * The day divider: what landed, from where, and the one thing worth noticing.
 *
 * Grouped into a single accessible node so a screen reader announces the day as
 * one heading rather than three loose fragments before every card.
 */
function DigestHeader({ day }: { day: DigestDay }) {
  const styles = useStyles();
  const label = dayLabel(day.dayStart);
  const summary = daySummary(day, (source: SourceId) => describe(source).label);
  const headline = dayHeadline(day);

  return (
    <View
      style={styles.dayHeader}
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${label}. ${summary}.${headline ? ` ${headline}.` : ''}`}
    >
      <View style={styles.dayHeaderRow}>
        <Text style={styles.dayLabel}>{label}</Text>
        {headline ? (
          <View style={styles.headlinePill}>
            <Text style={styles.headlineText}>{headline}</Text>
          </View>
        ) : null}
        <View style={styles.daySpacer} />
        <Text style={styles.daySummary} numberOfLines={1}>
          {summary}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  container: {
    flex: 1,
    backgroundColor: c.bg,
  },
  meta: {
    ...type.label,
    fontFamily: font.regular,
    color: c.textSubtle,
    paddingHorizontal: space.lg,
  },
  // One line, as in the design: the day in ink caps on the left, the counts
  // quieter on the right. Cards carry their own surface, so no rule is needed
  // to separate the days.
  dayHeader: {
    paddingHorizontal: space.lg + 2,
    paddingTop: space.lg,
    paddingBottom: space.sm,
    backgroundColor: c.bg,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  dayLabel: {
    ...type.eyebrow,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: font.bold,
    textTransform: 'uppercase',
    color: c.text,
  },
  daySpacer: {
    flex: 1,
  },
  daySummary: {
    ...type.caption,
    fontFamily: font.medium,
    color: c.textSubtle,
    flexShrink: 1,
  },
  headlinePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: c.surfaceAlt,
  },
  headlineText: {
    ...type.tag,
    color: c.textMuted,
    textTransform: 'uppercase',
  },
  listArea: {
    flex: 1,
  },
  listContent: {
    paddingBottom: space.xl,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
  loadingText: {
    ...type.caption,
    color: c.textMuted,
  },
  errorLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.xs,
  },
  errorText: {
    ...type.caption,
    color: c.textMuted,
    flex: 1,
  },
  errorAction: {
    ...type.caption,
    fontFamily: font.bold,
    color: c.text,
    textDecorationLine: 'underline',
  },
  newPill: {
    position: 'absolute',
    top: space.md,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.pill,
    backgroundColor: c.accent,
    ...shadow.raised,
  },
  newPillText: {
    ...type.micro,
    color: c.onAccent,
  },
  // One press treatment for every raised control, so they don't each drift.
  pressedLift: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
}));
