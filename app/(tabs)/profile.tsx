import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { AccessibilityInfo, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { clearAvatar, pickAvatar } from '@/lib/avatar';
import { successFeedback } from '@/lib/feedback';
import { dayDate } from '@/lib/filing';
import { SOURCE_IDS, describe } from '@/providers/registry';
import { usePreferences, type ThemePreference } from '@/store/preferences';
import { useProfile } from '@/store/profile';
import { useWatchlist } from '@/store/watchlist';
import { TabIcon } from '@/ui/components/TabIcon';
import { useTabBarSpace } from '@/ui/components/FloatingTabBar';
import { followSummary, type FollowLine } from '@/ui/followSummary';
import { useHideTabBarOnScroll } from '@/ui/tabBarVisibility';
import { TAB_ICONS } from '@/ui/tabIcons';
import { makeStyles, useTheme } from '@/ui/ThemeProvider';
import { FONT_FAMILIES, font, radius, space, tint, type } from '@/ui/theme';

/** The theme names as Settings shows them. */
const THEME_LABEL: Record<ThemePreference, string> = {
  system: 'System',
  dark: 'Blue',
  black: 'Black',
  light: 'White',
};

/**
 * The Profile tab: you, as this install knows you.
 *
 * Ripple has no account, so "you" is what you follow, what you have muted and
 * until when, how the app looks for you and when you last backed up — each a
 * way into the screen that changes it. It used to be a photo and four links,
 * one of them a second way into Settings.
 *
 * The photo is chosen with the system picker and kept on the device; nothing
 * is uploaded.
 */
export default function ProfileScreen() {
  const c = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const tabSpace = useTabBarSpace();
  // The bar slides away while this list is read.
  const barScroll = useHideTabBarOnScroll();
  const avatarUri = useProfile((s) => s.avatarUri);
  const lastBackupAt = useProfile((s) => s.lastBackupAt);
  const subjects = useWatchlist((s) => s.subjects);
  const theme = usePreferences((s) => s.theme);
  const face = usePreferences((s) => s.font);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const summary = useMemo(() => followSummary(subjects, SOURCE_IDS), [subjects]);

  const choose = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (await pickAvatar()) {
        successFeedback();
        AccessibilityInfo.announceForAccessibility('Profile photo updated');
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    clearAvatar();
    AccessibilityInfo.announceForAccessibility('Profile photo removed');
  };

  // Whole days, however long ago: "Oct 7 since backup" would not read.
  const backupDays = lastBackupAt ? Math.floor((Date.now() - lastBackupAt) / 86_400_000) : null;

  return (
    <ScrollView {...barScroll} style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: tabSpace }]}>
      <View style={styles.identity}>
        <Pressable
          onPress={choose}
          disabled={busy}
          style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={avatarUri ? 'Change profile photo' : 'Add a profile photo'}
          accessibilityHint="Opens your photo library"
        >
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.photo} accessibilityIgnoresInvertColors />
          ) : (
            <TabIcon spec={TAB_ICONS.profile} color={c.textMuted} knockColor={c.surface} selected={false} size={36} />
          )}
        </Pressable>
        <View style={styles.identityText}>
          <Text style={styles.name} accessibilityRole="header">
            Your Ripple
          </Text>
          <Text style={styles.note}>On this device only. There is no account, and nothing is uploaded.</Text>
          <View style={styles.photoActions}>
            <Pressable onPress={choose} disabled={busy} hitSlop={space.sm} accessibilityRole="button">
              <Text style={styles.link}>{avatarUri ? 'Change photo' : 'Add photo'}</Text>
            </Pressable>
            {avatarUri ? (
              <Pressable onPress={remove} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel="Remove profile photo">
                <Text style={styles.link}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
          {failed ? (
            <Text style={styles.note} accessibilityLiveRegion="polite">
              Couldn’t use that photo. Try another one.
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.stats}>
        <Stat value={String(summary.total)} label={summary.total === 1 ? 'follow' : 'follows'} />
        <Stat value={String(summary.muted)} label="muted" />
        <Stat
          value={backupDays === null ? '—' : backupDays === 0 ? 'Today' : `${backupDays}d`}
          label={backupDays === null ? 'no backup yet' : backupDays === 0 ? 'backed up' : 'since backup'}
          spoken={
            backupDays === null
              ? 'Not backed up yet'
              : backupDays === 0
                ? 'Backed up today'
                : `Backed up ${backupDays} day${backupDays === 1 ? '' : 's'} ago`
          }
        />
      </View>

      <View style={styles.group}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          What you follow
        </Text>
        <View style={styles.card}>
          {summary.lines.length === 0 ? (
            <Row icon="add-circle-outline" label="Follow your first subject" href="/add" last />
          ) : (
            summary.lines.map((line, i) => (
              <Row
                key={line.key}
                icon={line.group ? 'people-outline' : 'list-outline'}
                label={line.group ? line.group.label : describe(line.source!).label}
                detail={followDetail(line)}
                href="/watchlist"
                last={i === summary.lines.length - 1}
              />
            ))
          )}
        </View>
      </View>

      <View style={styles.card}>
        <Row
          icon="color-palette-outline"
          label="Appearance"
          detail={`${THEME_LABEL[theme]} · ${FONT_FAMILIES[face].label}`}
          href="/settings"
        />
        <Row
          icon="bookmark-outline"
          label="Back up your watchlist"
          detail={lastBackupAt ? `Last: ${dayDate(lastBackupAt)}` : 'Not yet'}
          href="/backup"
        />
        <Row icon="shield-checkmark-outline" label="Privacy Policy" href="/privacy" />
        <Row icon="reader-outline" label="Terms of Service" href="/terms" last />
      </View>
    </ScrollView>
  );
}

/** `3`, `3 · 1 muted`, `1 muted until Fri 24 Oct`. */
function followDetail(line: FollowLine): string {
  const parts: string[] = [];
  if (!line.group) parts.push(String(line.count));
  if (line.muted > 0) {
    const until = line.nextUnmute
      ? ` until ${new Date(line.nextUnmute).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
      : '';
    parts.push(`${line.group ? 'muted' : `${line.muted} muted`}${until}`);
  }
  if (line.group) parts.unshift(`${line.group.sources.length} sources`);
  return parts.join(' · ');
}

function Stat({ value, label, spoken }: { value: string; label: string; spoken?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat} accessible accessibilityLabel={spoken ?? `${value} ${label}`}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Row({
  icon,
  label,
  detail,
  href,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail?: string;
  href: Href;
  last?: boolean;
}) {
  const c = useTheme();
  const styles = useStyles();
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.row, !last && styles.rule, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
    >
      <Ionicons name={icon} size={20} color={c.textMuted} />
      <Text style={styles.rowLabel} numberOfLines={1}>
        {label}
      </Text>
      {detail ? (
        <Text style={styles.rowDetail} numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={c.textSubtle} />
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  screen: {
    flex: 1,
    backgroundColor: c.bg,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.lg,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingTop: space.sm,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    overflow: 'hidden',
  },
  photo: {
    width: 72,
    height: 72,
  },
  identityText: {
    flex: 1,
    gap: 3,
  },
  name: {
    ...type.title,
    color: c.text,
  },
  note: {
    ...type.caption,
    color: c.textSubtle,
  },
  photoActions: {
    flexDirection: 'row',
    gap: space.lg,
    marginTop: space.xs,
  },
  // Ink and underlined: small text never sits in the accent colour.
  link: {
    ...type.label,
    color: c.text,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.8,
  },
  stats: {
    flexDirection: 'row',
    gap: space.sm,
  },
  stat: {
    flex: 1,
    gap: 2,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  statValue: {
    ...type.mono,
    fontSize: 20,
    lineHeight: 26,
    color: c.text,
  },
  statLabel: {
    ...type.caption,
    color: c.textSubtle,
  },
  group: {
    gap: space.sm,
  },
  sectionTitle: {
    ...type.eyebrow,
    textTransform: 'uppercase',
    color: c.textSubtle,
    paddingHorizontal: space.xs,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.surface,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
  },
  rule: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  rowPressed: {
    backgroundColor: tint(c.accent, 0.08),
  },
  rowLabel: {
    ...type.body,
    fontFamily: font.medium,
    color: c.text,
    flex: 1,
  },
  rowDetail: {
    ...type.caption,
    color: c.textSubtle,
    flexShrink: 1,
  },
}));
