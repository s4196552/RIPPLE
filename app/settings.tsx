import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Font from 'expo-font';
import { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { ALL_DESCRIPTORS, getProvider } from '@/providers/registry';
import { openLink, tapFeedback } from '@/lib/feedback';
import { relativeTime } from '@/lib/time';
import { iconName } from '@/ui/icons';
import { usePreferences } from '@/store/preferences';
import { useFeed } from '@/store/feed';
import { useWatchlist } from '@/store/watchlist';
import { ProvenanceTag } from '@/ui/components/ProvenanceTag';
import { Segmented } from '@/ui/components/Segmented';
import { SourceBadge } from '@/ui/components/SourceBadge';
import { RippleLogo } from '@/ui/components/RippleLogo';
import { makeStyles, useTheme } from '@/ui/ThemeProvider';
import { FONT_ASSETS } from '@/ui/fontAssets';
import { FONT_CHOICES, FONT_FAMILIES, font, radius, space, type, type FontChoice } from '@/ui/theme';
import { LIFT_PRESETS, presetForLift, type LiftPreset } from '@/ui/tabBarDock';

/**
 * Settings — where the app accounts for itself.
 *
 * Deliberately not a pile of toggles. The useful thing to expose here is
 * *provenance*: which sources are live right now, which are running keyless,
 * and where each one's data actually comes from. A tracker that quietly
 * degrades to sample data is worse than one that says so, and this is the
 * screen where a user can check without reading the source.
 */
export default function SettingsScreen() {
  const c = useTheme();
  const styles = useStyles();
  const subjects = useWatchlist((s) => s.subjects);
  const signals = useFeed((s) => s.signals);
  const lastUpdated = useFeed((s) => s.lastUpdated);
  const resetFeed = useFeed((s) => s.reset);
  const [cleared, setCleared] = useState(false);

  const theme = usePreferences((s) => s.theme);
  const tones = usePreferences((s) => s.tones);
  const fontChoice = usePreferences((s) => s.font);
  const haptics = usePreferences((s) => s.haptics);
  const dailyDigest = usePreferences((s) => s.dailyDigest);
  const setPreference = usePreferences((s) => s.set);

  const paused = subjects.filter((s) => s.muted).length;

  const confirmClearCache = () => {
    Alert.alert(
      'Clear cached signals?',
      'Your watchlist is kept. The feed empties and refills on the next refresh.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            resetFeed();
            setCleared(true);
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Section title="Profile">
        <Text style={styles.sectionNote}>
          How this install is set up. There is no account — these stay on this device.
        </Text>

        <ChoiceRow
          label="Theme"
          value={theme}
          onChange={(v) => setPreference('theme', v)}
          options={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
            { value: 'system', label: 'System' },
          ]}
          help="Signal Orange. Dark is true black and the default; System follows your phone between Dark and Light."
        />

        <ChoiceRow
          label="Gains and losses"
          value={tones}
          onChange={(v) => setPreference('tones', v)}
          options={[
            { value: 'classic', label: 'Green / red' },
            { value: 'accessible', label: 'Green / orange' },
          ]}
          help={
            tones === 'accessible'
              ? 'Colours chosen to stay distinct with red-green colour blindness.'
              : 'The usual pair. Hard to tell apart with red-green colour blindness.'
          }
          preview={<TonePreview />}
        />

        <FontRow value={fontChoice} onChange={(v) => setPreference('font', v)} />

        <SwitchRow
          label="Group the feed by day"
          value={dailyDigest}
          onChange={(v) => setPreference('dailyDigest', v)}
        />

        <SwitchRow
          label="Haptic feedback"
          value={haptics}
          onChange={(v) => setPreference('haptics', v)}
          disabled={Platform.OS === 'web'}
          help={Platform.OS === 'web' ? 'Not available in a browser.' : undefined}
        />

        <TabBarRow />
      </Section>

      <Section title="Sources">
        <Text style={styles.sectionNote}>
          Every source is public data. Nothing here is behind a login, and nothing you follow
          leaves your device.
        </Text>

        {ALL_DESCRIPTORS.map((descriptor) => {
          const mode = getProvider(descriptor.id).mode();
          const following = subjects.filter((s) => s.source === descriptor.id).length;

          return (
            <View key={descriptor.id} style={styles.sourceRow}>
              <SourceBadge source={descriptor.id} size={26} />
              <View style={styles.sourceBody}>
                <Text style={styles.sourceName}>{descriptor.label}</Text>
                <Text style={styles.sourceMeta} numberOfLines={2}>
                  {descriptor.provenance}
                </Text>
              </View>
              <View style={styles.sourceRight}>
                <ProvenanceTag mode={mode} />
                <Text style={styles.sourceCount}>
                  {following} following
                </Text>
              </View>
            </View>
          );
        })}
      </Section>

      <Section title="Data">
        <Row label="Subjects followed" value={String(subjects.length)} />
        {paused > 0 && <Row label="Paused" value={String(paused)} />}
        <Row label="Signals cached" value={String(signals.length)} />
        <Row
          label="Last refreshed"
          value={lastUpdated ? `${relativeTime(lastUpdated)} ago` : 'Never'}
        />
        <Row label="Refresh interval" value="Every 10 minutes, while open" />

        <Pressable
          onPress={confirmClearCache}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          accessibilityRole="button"
          accessibilityLabel="Clear cached signals. Your watchlist is kept."
        >
          <Ionicons name="trash-outline" size={16} color={c.down} />
          <Text style={styles.buttonText}>Clear cached signals</Text>
        </Pressable>

        {cleared && (
          <Text style={styles.cleared} accessibilityLiveRegion="polite">
            Cleared. Pull to refresh on the Signals tab to refill.
          </Text>
        )}
      </Section>

      <Section title="About">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md }}>
          <RippleLogo size={48} decorative />
          <Text style={{ ...type.heading, color: c.text }}>Ripple</Text>
        </View>
        <Text style={styles.sectionNote}>
          Ripple watches public disclosure feeds — congressional trade filings, SEC Form 4s and
          presidential actions — and puts them in one reverse-chronological list.
        </Text>
        <Text style={styles.disclaimer}>
          Not investment advice. Disclosure filings are self-reported, often report a range rather
          than an exact figure, and can arrive weeks after the trade they describe. Ripple is
          independent and is not affiliated with Congress, the SEC, the Office of Government Ethics,
          the White House or any government agency. Records come from disclosures-clerk.house.gov,
          oge.gov, sec.gov and federalregister.gov, and every filing links to its official source.
        </Text>

        <PageRow icon="sparkles-outline" label="Show introduction" href="/onboarding" />
        <PageRow icon="reader-outline" label="Terms of Service" href="/terms" />

        <LinkRow
          icon="document-text-outline"
          label="House Clerk disclosures"
          url="https://disclosures-clerk.house.gov/PublicDisclosure"
        />
        <LinkRow icon="business-outline" label="SEC EDGAR" url="https://www.sec.gov/edgar" />
        <LinkRow
          icon="newspaper-outline"
          label="Federal Register"
          url="https://www.federalregister.gov/"
        />
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

/**
 * A labelled segmented control, with optional help copy underneath.
 *
 * The control itself is `Segmented`, which owns the radio semantics.
 */
function ChoiceRow<T extends string>({
  label,
  value,
  onChange,
  options,
  help,
  preview,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; spoken?: string }[];
  help?: string;
  preview?: React.ReactNode;
}) {
  const styles = useStyles();

  return (
    <View style={styles.choiceBlock}>
      <View style={styles.choiceHeader}>
        <Text style={styles.rowLabelStrong}>{label}</Text>
        {preview}
      </View>

      <Segmented label={label} value={value} onChange={onChange} options={options} fill />

      {/* Announced on change, because the copy is what explains the choice the
          user just made and nothing else on screen says it. */}
      {help ? (
        <Text style={styles.help} accessibilityLiveRegion="polite">
          {help}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Live swatches for the current tone pair.
 *
 * The words "green" and "orange" mean nothing next to the actual colours, and
 * this is the one setting whose whole point is what it looks like. Marked
 * decorative: the choice is already announced by the radio it sits beside.
 */
function TonePreview() {
  const c = useTheme();
  const styles = useStyles();

  return (
    <View style={styles.swatches} accessibilityElementsHidden importantForAccessibility="no">
      <View style={[styles.swatch, { backgroundColor: c.up }]} />
      <View style={[styles.swatch, { backgroundColor: c.down }]} />
    </View>
  );
}

/**
 * The interface face: one row, set in the current face, that opens the
 * chooser in a sheet. The six-card list used to sit inline and pushed every
 * other setting a screen further down, for a choice most people make once.
 *
 * In the sheet each option is set in its own face, which is the point of the
 * choice, and a sample at the top follows the pick, since the whole app
 * switches the moment one is chosen. Only the semibold of each face is loaded
 * for the names; `ThemeProvider` loads the rest of a face once it is picked.
 */
function FontRow({ value, onChange }: { value: FontChoice; onChange: (value: FontChoice) => void }) {
  const c = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [, setPreviewsLoaded] = useState(false);
  const current = FONT_FAMILIES[value];

  useEffect(() => {
    let live = true;
    const names = Object.fromEntries(
      FONT_CHOICES.map((choice) => {
        const name = FONT_FAMILIES[choice].semibold;
        return [name, FONT_ASSETS[choice][name]!];
      }),
    );
    Font.loadAsync(names)
      .then(() => live && setPreviewsLoaded(true))
      // A preview that fails to load shows in the current face; the choice
      // itself still works.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        accessibilityRole="button"
        accessibilityLabel={`Font, ${current.label}`}
        accessibilityHint="Choose the face every screen is set in"
      >
        <Text style={styles.rowLabelStrong}>Font</Text>
        <View style={styles.fontValue}>
          <Text style={[styles.fontValueText, Font.isLoaded(current.semibold) && { fontFamily: current.semibold }]} numberOfLines={1}>
            {current.label}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={c.textSubtle} />
        </View>
      </Pressable>

      <Modal transparent animationType="slide" visible={open} onRequestClose={() => setOpen(false)}>
        <View style={styles.sheetRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close">
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} />
          </Pressable>
          <View style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.grabber} />
            <Text style={styles.sheetTitle} accessibilityRole="header">
              Font
            </Text>
            <Text style={styles.sample}>
              Maria Elvira Salazar sold BRK.B, filed 13 of 45 days later.
            </Text>
            <ScrollView style={styles.sheetList} contentContainerStyle={styles.fontList}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Font" style={styles.fontList}>
                {FONT_CHOICES.map((choice) => {
                  const family = FONT_FAMILIES[choice];
                  const selected = choice === value;
                  return (
                    <Pressable
                      key={choice}
                      onPress={() => {
                        if (selected) return;
                        tapFeedback();
                        onChange(choice);
                      }}
                      style={({ pressed }) => [
                        styles.fontOption,
                        selected && styles.fontOptionOn,
                        pressed && styles.rowPressed,
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      aria-checked={selected}
                      accessibilityLabel={family.label}
                      accessibilityHint={family.note}
                    >
                      <View style={styles.fontText}>
                        <Text
                          style={[styles.fontName, Font.isLoaded(family.semibold) && { fontFamily: family.semibold }]}
                          numberOfLines={1}
                        >
                          {family.label}
                        </Text>
                        <Text style={styles.help}>{family.note}</Text>
                      </View>
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={22}
                        color={selected ? c.accent : c.textSubtle}
                      />
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.help}>
                Applies to every screen. Prices and tickers stay in IBM Plex Mono. Wider faces are set a
                touch smaller so everything still fits.
              </Text>
            </ScrollView>
            <Pressable
              onPress={() => setOpen(false)}
              style={({ pressed }) => [styles.sheetDone, pressed && styles.rowPressed]}
              accessibilityRole="button"
            >
              <Text style={styles.sheetDoneText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
  disabled = false,
  help,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  help?: string;
}) {
  const c = useTheme();
  const styles = useStyles();

  return (
    <View style={styles.switchBlock}>
      <View style={styles.switchRow}>
        <Text style={[styles.rowLabelStrong, disabled && styles.disabledText]}>{label}</Text>
        <Switch
          value={value}
          onValueChange={(next) => {
            tapFeedback();
            onChange(next);
          }}
          disabled={disabled}
          trackColor={{ false: c.surfaceAlt, true: c.accent }}
          // White in both themes, like the platform switches. `onAccent` is
          // near-black in dark, which drew a dark knob on a dark track.
          thumbColor="#FFFFFF"
          // react-native-web ignores `thumbColor` once on and paints its own
          // Material teal unless told otherwise. Not in RN's types.
          {...({ activeThumbColor: '#FFFFFF' } as object)}
          ios_backgroundColor={c.surfaceAlt}
          // No accessibilityRole: Switch is already a switch on native, and on
          // web the prop lands on the wrapper div as a second, unlabeled switch.
          accessibilityLabel={label}
          accessibilityState={{ checked: value, disabled }}
        />
      </View>
      {help ? <Text style={styles.help}>{help}</Text> : null}
    </View>
  );
}

/**
 * Where the tab bar sits.
 *
 * The bar can be held and dragged, but not everyone can drag: a screen
 * reader, Voice Control or Switch Control cannot, so the same choice is a set
 * of plain taps here (WCAG 2.5.7). A position placed by hand between the
 * presets leaves none of them selected, and the copy says so.
 */
function TabBarRow() {
  const lift = usePreferences((s) => s.tabBarLift);
  const setPreference = usePreferences((s) => s.set);
  const preset = presetForLift(lift);

  return (
    <ChoiceRow<LiftPreset | 'custom'>
      label="Tab bar position"
      value={preset ?? 'custom'}
      onChange={(v) => {
        if (v !== 'custom') setPreference('tabBarLift', LIFT_PRESETS[v]);
      }}
      options={[
        { value: 'bottom', label: 'Bottom' },
        { value: 'middle', label: 'Middle' },
        { value: 'top', label: 'Top' },
      ]}
      help={
        preset
          ? 'Or hold the tab bar and drag it anywhere between.'
          : 'Placed by hand. Pick a position, or hold the bar to move it again.'
      }
    />
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    // Grouped, or a screen reader reads every label and every value as separate
    // stops and the pairing has to be inferred from order.
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

/**
 * A row that goes to another screen in the app.
 *
 * Distinct from `LinkRow` on purpose: the trailing chevron and the absence of
 * "opens in a browser" are the only cues that this one stays inside Ripple,
 * and a screen reader gets the difference through the role rather than by
 * inference.
 */
function PageRow({ icon, label, href }: { icon: string; label: string; href: '/terms' | '/onboarding' }) {
  const c = useTheme();
  const styles = useStyles();
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.row, styles.linkRow, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={iconName(icon)} size={16} color={c.textMuted} />
      <Text style={styles.linkLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={14} color={c.textFaint} />
    </Pressable>
  );
}

function LinkRow({ icon, label, url }: { icon: string; label: string; url: string }) {
  const c = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => void openLink(url, label)}
      style={({ pressed }) => [styles.row, styles.linkRow, pressed && styles.rowPressed]}
      accessibilityRole="link"
      accessibilityLabel={`${label}. Opens the page.`}
    >
      <Ionicons name={iconName(icon)} size={16} color={c.textMuted} />
      <Text style={styles.linkLabel}>{label}</Text>
      <Ionicons name="open-outline" size={14} color={c.textFaint} />
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  screen: {
    flex: 1,
    backgroundColor: c.bg,
  },
  content: {
    padding: space.lg,
    gap: space.xl,
    paddingBottom: space.xxl,
  },
  section: {
    gap: space.sm,
  },
  sectionTitle: {
    ...type.label,
    color: c.textMuted,
    paddingLeft: space.xs,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    overflow: 'hidden',
  },
  sectionNote: {
    ...type.bodyTight,
    color: c.textMuted,
    padding: space.lg,
    paddingBottom: space.sm,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  sourceBody: {
    flex: 1,
    gap: 2,
  },
  sourceName: {
    ...type.label,
    color: c.text,
  },
  sourceMeta: {
    ...type.caption,
    color: c.textMuted,
  },
  sourceRight: {
    alignItems: 'flex-end',
    gap: space.xs,
  },
  sourceCount: {
    ...type.caption,
    color: c.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  rowPressed: {
    backgroundColor: c.surfaceAlt,
  },
  choiceBlock: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  choiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  swatches: {
    flexDirection: 'row',
    gap: space.xs,
  },
  fontList: {
    gap: space.xs,
  },
  fontValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    flexShrink: 1,
  },
  fontValueText: {
    ...type.body,
    color: c.textMuted,
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '85%',
    backgroundColor: c.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: space.lg,
    paddingBottom: 32,
    gap: space.md,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: c.border,
  },
  sheetTitle: {
    ...type.title,
    color: c.text,
  },
  // Set in the chosen face, like the rest of the app, so it changes as you pick.
  sample: {
    ...type.body,
    color: c.text,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  sheetList: {
    flexGrow: 0,
  },
  sheetDone: {
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
  },
  sheetDoneText: {
    ...type.label,
    fontSize: 15,
    color: c.onAccent,
  },
  fontOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
  },
  // Thicker, accent-coloured edge as well as the filled radio, so the
  // selection does not rest on colour alone.
  fontOptionOn: {
    borderWidth: 2,
    borderColor: c.accent,
  },
  fontText: {
    flex: 1,
    gap: 2,
  },
  fontName: {
    ...type.heading,
    color: c.text,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  switchBlock: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
    gap: space.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  disabledText: {
    color: c.textFaint,
  },
  help: {
    ...type.caption,
    color: c.textMuted,
    lineHeight: 17,
  },
  rowLabel: {
    ...type.bodyTight,
    color: c.textMuted,
    flexShrink: 1,
  },
  rowLabelStrong: {
    ...type.bodyTight,
    color: c.text,
    flexShrink: 1,
  },
  rowValue: {
    ...type.bodyTight,
    color: c.text,
    fontFamily: font.semibold,
  },
  linkRow: {
    justifyContent: 'flex-start',
  },
  linkLabel: {
    ...type.bodyTight,
    color: c.text,
    flex: 1,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  buttonPressed: {
    backgroundColor: c.surfaceAlt,
  },
  // Ink: the red-orange icon marks it destructive; the shared `down` tone is
  // below AA as small text on White.
  buttonText: {
    ...type.label,
    color: c.text,
  },
  cleared: {
    ...type.caption,
    color: c.textMuted,
    padding: space.md,
    paddingTop: 0,
    textAlign: 'center',
  },
  disclaimer: {
    ...type.caption,
    color: c.textMuted,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    lineHeight: 17,
  },
}));
