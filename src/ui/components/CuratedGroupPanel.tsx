import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useGroupMembers } from '@/hooks/useGroupMembers';
import { describe } from '@/providers/registry';
import type { SubjectResult } from '@/providers/types';
import type { WatchedSubject } from '@/store/watchlist';
import { makeStyles, useTheme } from '../ThemeProvider';
import { radius, space, type } from '../theme';
import { subjectAvatar } from '../subjectAvatar';
import { Avatar } from './Avatar';

/** Rows per source before "Show all", so twenty cabinet members do not bury the rest. */
const PREVIEW = 5;

/**
 * What sits inside a followed curated group, source by source.
 *
 * A group like "Trump circle" is one watched subject per source; the watchlist
 * draws them as one row, and this is what that row opens to: for each part,
 * who is in it and a way to that part's own filings. Members are fetched per
 * part on first open, as a party's are.
 */
export function CuratedGroupPanel({ parts }: { parts: readonly WatchedSubject[] }) {
  const styles = useStyles();
  return (
    <View style={styles.sunk}>
      <View style={styles.panel}>
        {parts.map((part) => (
          <PartMembers key={part.source} part={part} />
        ))}
      </View>
    </View>
  );
}

function PartMembers({ part }: { part: WatchedSubject }) {
  const c = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const meta = describe(part.source);
  const { members, failed } = useGroupMembers(part.source, part.handle);
  const [showAll, setShowAll] = useState(false);

  const open = (source: SubjectResult['source'], handle: string) =>
    router.push({ pathname: '/subject/[source]/[handle]', params: { source, handle } });

  const visible = members && !showAll ? members.slice(0, PREVIEW) : members;

  return (
    <View style={styles.part}>
      {/* The part's own feed: every filing this source holds for the group. */}
      <Pressable
        onPress={() => open(part.source, part.handle)}
        style={({ pressed }) => [styles.partHead, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${meta.label}${part.muted ? ', muted' : ''}. View the group’s ${meta.label} filings.`}
      >
        <View style={[styles.dot, { backgroundColor: meta.color }]} />
        <Text style={styles.partTitle}>{meta.label}</Text>
        {part.muted ? <Text style={styles.partMuted}>MUTED</Text> : null}
        <View style={styles.flex} />
        <Text style={styles.partLink}>Filings</Text>
        <Ionicons name="chevron-forward" size={14} color={c.textMuted} />
      </Pressable>

      {members === null && !failed && (
        <View style={styles.status}>
          <ActivityIndicator size="small" color={c.textMuted} />
          <Text style={styles.statusText}>Finding members…</Text>
        </View>
      )}
      {failed && (
        <Text style={styles.statusText} accessibilityLiveRegion="polite">
          Couldn’t load members. Close this list and open it again to retry.
        </Text>
      )}
      {members && members.length === 0 && !failed && (
        <Text style={styles.statusText}>No one in this part has filed yet.</Text>
      )}

      {visible?.map((m) => {
        const avatar = subjectAvatar(m.source, m.handle, m.avatarUrl);
        return (
          <Pressable
            key={`${m.source}:${m.handle}`}
            onPress={() => open(m.source, m.handle)}
            style={({ pressed }) => [styles.member, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${m.displayName}${m.subtitle ? `, ${m.subtitle}` : ''}. View their filings.`}
          >
            <Avatar {...avatar} name={m.displayName} size={30} />
            <View style={styles.memberBody}>
              <Text style={styles.memberName} numberOfLines={1}>
                {m.displayName}
              </Text>
              {m.subtitle ? (
                <Text style={styles.memberSubtitle} numberOfLines={1}>
                  {m.subtitle}
                </Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
          </Pressable>
        );
      })}

      {members && members.length > PREVIEW && (
        <Pressable
          onPress={() => setShowAll((v) => !v)}
          style={styles.more}
          accessibilityRole="button"
          accessibilityLabel={showAll ? `Show fewer in ${meta.label}` : `Show all ${members.length} in ${meta.label}`}
        >
          <Text style={styles.moreText}>{showAll ? 'Show fewer' : `Show all ${members.length}`}</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  // Sunk into the page colour under the group's row, with a rail down the
  // left, as an opened party is drawn.
  sunk: {
    backgroundColor: c.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  panel: {
    marginLeft: 26,
    paddingLeft: 20,
    paddingRight: 14,
    paddingVertical: space.sm,
    gap: space.sm,
    borderLeftWidth: 2,
    borderLeftColor: c.border,
  },
  flex: {
    flex: 1,
  },
  part: {
    gap: 2,
  },
  partHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    borderRadius: radius.md,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  partTitle: {
    ...type.label,
    color: c.text,
  },
  partMuted: {
    ...type.tag,
    color: c.textMuted,
  },
  partLink: {
    ...type.caption,
    color: c.textMuted,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
  },
  statusText: {
    ...type.caption,
    color: c.textMuted,
    paddingVertical: space.xs,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    paddingVertical: space.xs,
    borderRadius: radius.md,
  },
  pressed: {
    backgroundColor: c.surfaceAlt,
  },
  memberBody: {
    flex: 1,
    gap: 1,
  },
  memberName: {
    ...type.label,
    color: c.text,
  },
  memberSubtitle: {
    ...type.caption,
    color: c.textMuted,
  },
  more: {
    minHeight: 44,
    justifyContent: 'center',
  },
  moreText: {
    ...type.label,
    color: c.text,
    textDecorationLine: 'underline',
  },
}));
