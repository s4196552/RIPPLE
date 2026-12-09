import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { curatedGroup } from '@/groups/curated';
import { useDebounced } from '@/hooks/useDebounced';
import { partyTag, withoutParty } from '@/lib/filing';
import { buildSections, searchable, type SearchSection } from '@/lib/globalSearch';
import { isAbort } from '@/lib/http';
import { SOURCE_IDS, describe, getProvider } from '@/providers/registry';
import type { SourceId, SubjectResult } from '@/providers/types';
import { Avatar } from '@/ui/components/Avatar';
import { subjectAvatar } from '@/ui/subjectAvatar';
import { makeStyles, useTheme } from '@/ui/ThemeProvider';
import { font, space, type } from '@/ui/theme';

/** The order sections appear in: people first, then companies and markets. */
const ORDER: SourceId[] = (['congress', 'officials', 'insider', 'stocks', 'funds', 'policy'] as SourceId[]).filter(
  (id) => SOURCE_IDS.includes(id),
);

/**
 * One search across every source, from the header.
 *
 * Follow searches one source at a time, which means knowing first whether a
 * name is a member of Congress, an official or a company insider. This asks
 * every source at once and lists what each found. A result opens the
 * subject's page (or, for a ticker, the ticker page), where it can be
 * followed; nothing is followed from here.
 *
 * Each source answers on its own and its section appears when it does, so a
 * slow source never holds up a fast one.
 */
export default function SearchScreen() {
  const c = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const navigation = useNavigation();
  const inputRef = useRef<TextInputInstance>(null);

  const [query, setQuery] = useState('');
  const term = useDebounced(query.trim(), 300);
  const [results, setResults] = useState<Partial<Record<SourceId, SubjectResult[]>>>({});
  const [pending, setPending] = useState<ReadonlySet<SourceId>>(new Set());
  const [failed, setFailed] = useState<ReadonlySet<SourceId>>(new Set());

  useLayoutEffect(() => {
    navigation.setOptions({ title: 'Search' });
  }, [navigation]);

  useEffect(() => {
    setResults({});
    setFailed(new Set());
    if (!searchable(term)) {
      setPending(new Set());
      return;
    }

    const controller = new AbortController();
    setPending(new Set(ORDER));

    for (const source of ORDER) {
      getProvider(source)
        .searchSubjects(term, controller.signal)
        .then((found) => {
          if (controller.signal.aborted) return;
          setResults((prev) => ({ ...prev, [source]: found }));
        })
        .catch((err) => {
          if (controller.signal.aborted || isAbort(err)) return;
          setFailed((prev) => new Set(prev).add(source));
        })
        .finally(() => {
          if (controller.signal.aborted) return;
          setPending((prev) => {
            const next = new Set(prev);
            next.delete(source);
            return next;
          });
        });
    }

    return () => controller.abort();
  }, [term]);

  const sections = useMemo(() => buildSections(results, ORDER), [results]);
  const searching = pending.size > 0;
  const total = sections.reduce((n, s) => n + s.data.length, 0);

  // Announced once, when every source has answered.
  useEffect(() => {
    if (searching || !searchable(term)) return;
    AccessibilityInfo.announceForAccessibility(total === 0 ? 'No matches' : `${total} result${total === 1 ? '' : 's'}`);
  }, [searching, term, total]);

  const open = (item: SubjectResult) => {
    if (item.source === 'stocks') {
      router.push({ pathname: '/ticker/[symbol]', params: { symbol: item.handle.replace(/^\$/, '') } });
      return;
    }
    router.push({ pathname: '/subject/[source]/[handle]', params: { source: item.source, handle: item.handle } });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <View style={styles.field}>
          <Ionicons name="search" size={20} color={c.textMuted} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            autoFocus
            placeholder="People, companies, tickers, topics"
            placeholderTextColor={c.textSubtle}
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search every source"
          />
          {searching ? <ActivityIndicator size="small" color={c.textMuted} /> : null}
          {query.length > 0 ? (
            <Pressable
              onPress={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              style={styles.clear}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={20} color={c.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <SectionList<SubjectResult, SearchSection>
        sections={sections}
        keyExtractor={(item) => `${item.source}:${item.handle}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.listContent}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={styles.section} accessibilityRole="header">
            {section.key === 'groups' ? 'Groups' : describe(section.key).label}
          </Text>
        )}
        renderItem={({ item, index, section }) => (
          <ResultRow
            item={item}
            first={index === 0}
            last={index === section.data.length - 1}
            onPress={() => open(item)}
          />
        )}
        ListEmptyComponent={
          <EmptyState term={term} query={query} searching={searching} failed={[...failed]} />
        }
        ListFooterComponent={
          sections.length > 0 && failed.size > 0 ? (
            <Text style={styles.note}>
              Couldn’t search {[...failed].map((s) => describe(s).label).join(', ')}. Check your connection and try
              again.
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}

function ResultRow({
  item,
  first,
  last,
  onPress,
}: {
  item: SubjectResult;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  const styles = useStyles();
  const group = curatedGroup(item.source, item.handle);
  const party = partyTag(item.subtitle);
  const sub = group ? group.blurb : party ? withoutParty(item.subtitle) : item.subtitle;
  const name = group ? group.label : item.displayName;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        first && styles.rowFirst,
        last && styles.rowLast,
        !first && styles.rowRule,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${name}${party ? `, ${party}` : ''}${sub ? `, ${sub}` : ''}`}
      accessibilityHint={item.source === 'stocks' ? 'Opens the ticker page' : 'Opens their page'}
    >
      <Avatar {...subjectAvatar(item.source, item.handle, item.avatarUrl)} name={name} size={40} />
      <View style={styles.rowBody}>
        <Text style={styles.rowName} numberOfLines={1}>
          {name}
        </Text>
        {party || sub ? (
          <Text style={styles.rowSubtitle} numberOfLines={2}>
            {party ? <Text style={styles.party}>{party} </Text> : null}
            {sub}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.textSubtle} />
    </Pressable>
  );
}

function EmptyState({
  term,
  query,
  searching,
  failed,
}: {
  term: string;
  query: string;
  searching: boolean;
  failed: SourceId[];
}) {
  const styles = useStyles();
  if (!searchable(query)) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Search everything Ripple reads</Text>
        <Text style={styles.emptyText}>
          Members of Congress, executive officials, company insiders, tickers, funds and policy topics, all at once.
          Your search goes to each public source, the same as searching it in Follow.
        </Text>
      </View>
    );
  }
  if (searching || term !== query.trim()) return null;
  if (failed.length > 0 && failed.length === ORDER.length) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Search failed. Check your connection and try again.</Text>
      </View>
    );
  }
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>Nothing matches “{term}”.</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  screen: {
    flex: 1,
    backgroundColor: c.bg,
  },
  top: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: c.accent,
    backgroundColor: c.surface,
  },
  input: {
    flex: 1,
    ...type.body,
    fontSize: 16,
    fontFamily: font.medium,
    color: c.text,
    minWidth: 0,
    paddingVertical: space.sm,
  },
  clear: {
    width: 36,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xxl,
  },
  section: {
    ...type.caption,
    fontFamily: font.semibold,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: c.textSubtle,
    paddingTop: 22,
    paddingBottom: space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: space.md,
    backgroundColor: c.surface,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
  },
  rowFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  rowLast: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  rowRule: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.8,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowName: {
    ...type.body,
    fontFamily: font.semibold,
    color: c.text,
  },
  rowSubtitle: {
    ...type.caption,
    color: c.textMuted,
  },
  party: {
    fontFamily: font.semibold,
    color: c.text,
  },
  empty: {
    paddingTop: space.xl,
    gap: space.sm,
  },
  emptyTitle: {
    ...type.heading,
    color: c.text,
  },
  emptyText: {
    ...type.bodyTight,
    color: c.textMuted,
  },
  note: {
    ...type.caption,
    color: c.textMuted,
    paddingTop: space.md,
  },
}));
