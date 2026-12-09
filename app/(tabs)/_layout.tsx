import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useFeedSync } from '@/hooks/useFeedSync';
import { useWatchlist } from '@/store/watchlist';
import { usePreferences } from '@/store/preferences';
import { useTheme } from '@/ui/ThemeProvider';
import { space, tapSlop, type } from '@/ui/theme';
import { FloatingTabBar } from '@/ui/components/FloatingTabBar';
import { RippleLogo } from '@/ui/components/RippleLogo';

export default function TabsLayout() {
  const c = useTheme();
  // Mounted here, not on the feed screen: this component outlives all three
  // tabs, so the data is loading whichever tab the user opens first. Landing on
  // Timeline used to show an empty axis until you had visited Signals.
  useFeedSync();

  // First launch: the introduction, before any tab. The feed is already
  // syncing above, so it has content waiting by the time it is finished.
  const onboarded = usePreferences((s) => s.onboarded);
  if (!onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      // Our own floating pill, the same on every tab. See FloatingTabBar.
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        headerTitleAlign: 'left',
        // The logo, then the tab's name in capitals, with Follow and Settings
        // on the right. Capitals come from `textTransform`, so a screen reader
        // still reads "Signals" as a word rather than spelling it out.
        headerTitle: ({ children }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 }}>
            <RippleLogo size={28} />
            <Text
              accessibilityRole="header"
              // A last resort: the compact Follow button below leaves room for
              // WATCHLIST in every face at 320, but a title must never run
              // under the buttons.
              numberOfLines={1}
              style={{ ...type.title, letterSpacing: 1, textTransform: 'uppercase', color: c.text, flexShrink: 1 }}
            >
              {children}
            </Text>
          </View>
        ),
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.bg },
        // No back/forward/home cluster on the tabs. Back is always inert at a
        // tab root and home duplicates the first tab. Stack screens still get
        // it from the root layout.
        headerRight: () => <HeaderActions route={route.name} />,
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Signals' }} />
      <Tabs.Screen name="trades" options={{ title: 'Trades' }} />
      <Tabs.Screen name="timeline" options={{ title: 'Timeline' }} />
      <Tabs.Screen name="watchlist" options={{ title: 'Watchlist' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

/**
 * Follow and Settings, on every tab.
 *
 * Follow is the one primary action in the app, so it lives in the header
 * where every tab can reach it — it was a floating button on Signals alone.
 * Settings is not a destination anyone visits often, so it is an icon.
 *
 * One Follow per screen: the empty watchlist has its own, so the header's
 * steps aside there rather than sitting a few centimetres above a twin.
 */
function HeaderActions({ route }: { route: string }) {
  const c = useTheme();
  const router = useRouter();
  const watchlistEmpty = useWatchlist((s) => s.subjects.length === 0);
  const showFollow = !(route === 'watchlist' && watchlistEmpty);
  // Under 360 wide (the smallest iPhones and many budget Androids) the word
  // "Follow" is what pushes the title into the buttons, in every face. The
  // button keeps its colour, icon and spoken label; only the word goes.
  // WATCHLIST, the widest title, needs the room up to 410 now that Search
  // sits beside Settings.
  const width = useWindowDimensions().width;
  const compact = width < 360 || (route === 'watchlist' && width < 410);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingRight: space.sm }}>
      {showFollow && (
        <Pressable
          onPress={() => router.push('/add')}
          style={({ pressed }) => ({
            height: 40,
            minWidth: 40,
            paddingLeft: compact ? 0 : space.md,
            paddingRight: compact ? 0 : space.lg,
            borderRadius: 20,
            backgroundColor: c.accent,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            opacity: pressed ? 0.85 : 1,
          })}
          hitSlop={tapSlop(40)}
          accessibilityRole="button"
          accessibilityLabel="Follow a subject"
        >
          <Ionicons name="add" size={compact ? 22 : 20} color={c.onAccent} />
          {compact ? null : <Text style={{ ...type.label, fontSize: 15, color: c.onAccent }}>Follow</Text>}
        </Pressable>
      )}
      <Pressable
        onPress={() => router.push('/search')}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        accessibilityRole="button"
        accessibilityLabel="Search"
      >
        <Ionicons name="search" size={23} color={c.text} />
      </Pressable>
      <Pressable
        onPress={() => router.push('/settings')}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        accessibilityRole="button"
        accessibilityLabel="Settings"
      >
        <Ionicons name="settings-outline" size={24} color={c.text} />
      </Pressable>
    </View>
  );
}
