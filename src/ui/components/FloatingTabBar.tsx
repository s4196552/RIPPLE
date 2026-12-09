import { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tabs } from 'expo-router';
import { tapFeedback } from '@/lib/feedback';
import { usePreferences } from '@/store/preferences';
import { useProfile } from '@/store/profile';
import { makeStyles, useTheme } from '../ThemeProvider';
import { TAB_ICONS, type TabName } from '../tabIcons';
import { clampRaise, dockBounds, dockTravel, liftForRaise, raiseForLift, snapRaise } from '../tabBarDock';
import { useTabBarVisibility } from '../tabBarVisibility';
import { font, tint, type } from '../theme';
import { TabIcon } from './TabIcon';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The pill's own height. */
const BAR_HEIGHT = 68;
/** Gap between the pill and the bottom edge, above any home-indicator inset. */
const BAR_GAP = 10;
/** The pill's inner padding and the gap between tabs. */
const BAR_PADDING = 6;
const TAB_GAP = 2;
/** How long the selector takes to slide from one tab to the next. */
const SLIDE_MS = 260;
/**
 * How long a hold picks the bar up. Shorter than a tab's own long press
 * (500ms), so the drag wins and the tab underneath is cancelled, not opened.
 */
const PICK_UP_MS = 350;
/**
 * Room kept for a tab screen's header, so the bar can never be dropped over
 * the Settings button — the one place that can put it back. The navigator's
 * own header height is 64 on Android and web and 44 on iOS; the larger serves.
 */
const HEADER_HEIGHT = 64;
/** How much the bar grows while held, so it reads as picked up. */
const LIFTED_SCALE = 1.04;
/** How long the bar takes to slide away for reading, or back. */
const HIDE_MS = 200;
/** How far a raised bar sinks as it fades away for reading. */
const FADE_DROP = 24;
/** How long the one-time "drag to move" tip stays up. */
const TIP_MS = 4000;
/**
 * How far a finger on the selected tab must travel sideways before it is
 * sliding the selector rather than tapping, and how far up or down before it
 * is left to the hold that moves the bar.
 */
const SLIDE_START = 10;
const SLIDE_CANCEL_Y = 14;

/**
 * Room a tab screen must leave at the bottom of its scroll content, so the
 * last row can scroll clear of the floating bar instead of ending under it.
 */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return BAR_HEIGHT + Math.max(insets.bottom, BAR_GAP) + BAR_GAP + 8;
}

/**
 * The tab bar: one rounded pill floating above the bottom edge, the same on
 * every tab, with the content scrolling underneath it.
 *
 * Replaces the navigator's default bar so the shape and the icons are ours.
 * It keeps the default's behaviour: a press emits `tabPress` (so a screen can
 * still scroll-to-top on a second tap) and only navigates when not already
 * there, and each button is a `tab` with its selected state, inside a
 * `tablist`, so a screen reader announces it as a tab bar.
 *
 * The selected tab's highlight is one shared selector that slides to the new
 * tab rather than jumping, so the move from page to page reads as one motion.
 * With Reduce Motion on, it moves instantly.
 *
 * The selector can also be taken by hand: press the selected tab and slide
 * sideways, and it follows the finger, lighting each tab it crosses; letting
 * go opens the tab it is over. Off with a screen reader, like the bar drag.
 *
 * Holding the bar picks it up; dragging moves it up or down and letting go
 * leaves it there, remembered across launches as `tabBarLift`. It stays
 * between the bottom edge and the header (see `@/ui/tabBarDock`), and
 * Settings puts it back. With a screen reader on the drag is off — a
 * VoiceOver or TalkBack hold is a tab's own long press, and the tabs are
 * reachable wherever the bar sits.
 *
 * A short handle on its top edge says it can be held, and the first pick-up
 * shows a one-line tip saying what the drag does and how to undo it. A drop
 * close to either end settles on it. Once raised, the bar fades away while a
 * list scrolls down (see `@/ui/tabBarVisibility`), so it never sits over what
 * is being read; at the bottom it stays.
 */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const c = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const avatarUri = useProfile((s) => s.avatarUri);
  const lift = usePreferences((s) => s.tabBarLift);
  const setPreference = usePreferences((s) => s.set);
  const tipSeen = usePreferences((s) => s.tabBarTipSeen);
  const reduceMotion = useReducedMotion();
  const screenReader = useScreenReaderEnabled();
  const scrollHidden = useTabBarVisibility((s) => s.hidden);
  const setScrollHidden = useTabBarVisibility((s) => s.setHidden);
  const [showTip, setShowTip] = useState(false);

  const bounds = dockBounds({
    frameHeight: frame.height,
    insetTop: insets.top,
    insetBottom: insets.bottom,
    barHeight: BAR_HEIGHT,
    gap: BAR_GAP,
    headerHeight: HEADER_HEIGHT,
  });
  const travel = dockTravel(bounds);

  // Points above the usual place. Follows the saved position — a drop, a
  // reset from Settings, a rotation — and the finger while held.
  const raise = useSharedValue(raiseForLift(lift, travel));
  const raiseAtPickUp = useSharedValue(0);
  const held = useSharedValue(0);
  const dragging = useRef(false);
  // On native a drag cancels the tab under the finger. Web has no such
  // hand-off, so a drop there would also land as a tap; this skips that one.
  const draggedThisTouch = useRef(false);

  // Instant rather than animated: the saved position arrives from disk just
  // after launch, and a reset happens in Settings, over the tabs, so there is
  // never a move here worth watching. After a drop it is already in place.
  // The position the last drop saved. The bar is already easing there, so the
  // saved value coming back must not cut the snap short.
  const droppedLift = useRef<number | null>(null);
  useEffect(() => {
    if (dragging.current) return;
    if (droppedLift.current === lift) {
      droppedLift.current = null;
      return;
    }
    raise.value = raiseForLift(lift, travel);
  }, [lift, travel, raise]);

  const pickUp = () => {
    dragging.current = true;
    draggedThisTouch.current = true;
    setScrollHidden(false);
    tapFeedback(Haptics.ImpactFeedbackStyle.Medium);
    if (!tipSeen) {
      setShowTip(true);
      setPreference('tabBarTipSeen', true);
    }
  };

  useEffect(() => {
    if (!showTip) return;
    const timer = setTimeout(() => setShowTip(false), TIP_MS);
    return () => clearTimeout(timer);
  }, [showTip]);

  // Away while a list is read, but only once the bar has been raised over it:
  // at the bottom it covers nothing the list's end padding does not clear, so
  // the default bar stays put. Never for a screen reader, which needs the tabs
  // wherever focus is. A new tab always opens with the bar in view.
  const hidden = scrollHidden && !screenReader && lift > 0;
  const hide = useSharedValue(0);
  useEffect(() => {
    hide.value = withTiming(hidden ? 1 : 0, { duration: HIDE_MS, easing: Easing.out(Easing.cubic) });
  }, [hidden, hide]);
  useEffect(() => {
    setScrollHidden(false);
  }, [state.index, setScrollHidden]);
  const drop = (raised: number) => {
    const saved = liftForRaise(raised, travel);
    tapFeedback();
    if (saved !== lift) droppedLift.current = saved;
    setPreference('tabBarLift', saved);
    dragging.current = false;
  };

  const drag = Gesture.Pan()
    .enabled(!screenReader && travel > 0)
    .activateAfterLongPress(PICK_UP_MS)
    .onStart(() => {
      raiseAtPickUp.value = raise.value;
      held.value = withTiming(1, { duration: reduceMotion ? 0 : 120 });
      scheduleOnRN(pickUp);
    })
    .onUpdate((e) => {
      // Up the screen is a negative translation and a larger raise.
      raise.value = clampRaise(raiseAtPickUp.value - e.translationY, travel);
    })
    .onEnd(() => {
      // Close to either end, it settles on that end (see `snapRaise`).
      const settled = snapRaise(raise.value, travel);
      raise.value = reduceMotion ? settled : withTiming(settled, { duration: 120, easing: Easing.out(Easing.cubic) });
      scheduleOnRN(drop, settled);
    })
    .onFinalize(() => {
      held.value = withTiming(0, { duration: reduceMotion ? 0 : 120 });
    });

  // At the bottom, going away slides below the edge. Raised, that slide would
  // streak across the whole list, so it fades with a short drop instead.
  const away = bounds.min + BAR_HEIGHT + 24;
  const dockStyle = useAnimatedStyle(() => {
    const raised = raise.value > 0;
    const fade = reduceMotion || raised;
    const sink = reduceMotion ? 0 : raised ? hide.value * FADE_DROP : hide.value * away;
    return {
      opacity: fade ? 1 - hide.value : 1,
      transform: [
        { translateY: -raise.value + sink },
        { scale: reduceMotion ? 1 : 1 + (LIFTED_SCALE - 1) * held.value },
      ],
    };
  });

  // Every tab is the same width (flex: 1), so the selector's position is the
  // index times one tab plus its gap. Measured from the bar, because the pill
  // spans the screen less its margins and that varies by device.
  const [innerWidth, setInnerWidth] = useState(0);
  const count = state.routes.length;
  const tabWidth = innerWidth > 0 ? (innerWidth - TAB_GAP * (count - 1)) / count : 0;
  const offset = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (tabWidth === 0) return;
    const target = state.index * (tabWidth + TAB_GAP);
    // The first placement is instant, so the selector never slides in from
    // the left edge on launch.
    if (!placed.current || reduceMotion) {
      offset.value = target;
      placed.current = true;
      return;
    }
    offset.value = withTiming(target, { duration: SLIDE_MS, easing: Easing.out(Easing.cubic) });
  }, [state.index, tabWidth, reduceMotion, offset]);

  const onBarLayout = (e: LayoutChangeEvent) =>
    setInnerWidth(e.nativeEvent.layout.width - BAR_PADDING * 2);

  const selectorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  // The tab the selector is over while it is being slid by hand, so that tab
  // lights up before it is opened. Null when nothing is being slid.
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const slideFrom = useSharedValue(0);
  const slideIndex = useSharedValue(0);
  const step = tabWidth + TAB_GAP;
  const lastStop = (count - 1) * step;
  const selectedLeft = BAR_PADDING + state.index * step;

  const startSlide = () => {
    draggedThisTouch.current = true;
    setScrollHidden(false);
    setHoverIndex(state.index);
  };
  const crossTab = (index: number) => {
    tapFeedback();
    setHoverIndex(index);
  };
  const endSlide = (index: number) => {
    setHoverIndex(null);
    const route = state.routes[index];
    if (!route || index === state.index) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!event.defaultPrevented) navigateToTab(route.key);
  };

  const slide = Gesture.Pan()
    .enabled(!screenReader && tabWidth > 0)
    .activeOffsetX([-SLIDE_START, SLIDE_START])
    .failOffsetY([-SLIDE_CANCEL_Y, SLIDE_CANCEL_Y])
    .onTouchesDown((e, manager) => {
      // Only the selected tab can be taken; a slide starting anywhere else is
      // left to that tab's own press and to the hold that moves the bar.
      const x = e.allTouches[0]?.x ?? -1;
      if (x < selectedLeft || x > selectedLeft + tabWidth) manager.fail();
    })
    .onStart(() => {
      slideFrom.value = offset.value;
      slideIndex.value = state.index;
      scheduleOnRN(startSlide);
    })
    .onUpdate((e) => {
      const next = Math.min(Math.max(slideFrom.value + e.translationX, 0), lastStop);
      offset.value = next;
      const index = Math.round(next / step);
      if (index !== slideIndex.value) {
        slideIndex.value = index;
        scheduleOnRN(crossTab, index);
      }
    })
    .onEnd(() => {
      const index = Math.round(offset.value / step);
      const target = index * step;
      offset.value = reduceMotion ? target : withTiming(target, { duration: 160, easing: Easing.out(Easing.cubic) });
      scheduleOnRN(endSlide, index);
    })
    .onFinalize((_e, success) => {
      if (success) return;
      // Cancelled after it started: put the selector back on the open tab.
      scheduleOnRN(setHoverIndex, null);
    });

  // Whichever wins first: sliding sideways from the selected tab, or holding
  // still long enough to pick the bar up.
  const barGestures = Gesture.Race(slide, drag);

  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'box-none'}
      style={[styles.dock, { bottom: bounds.min }, dockStyle]}
    >
      {showTip ? (
        <View style={styles.tipWrap} pointerEvents="none">
          <View style={styles.tip} accessibilityLiveRegion="polite">
            <Text style={styles.tipText}>Drag to move the bar. Settings puts it back.</Text>
          </View>
          <View style={styles.tipArrow} />
        </View>
      ) : null}
      <GestureDetector gesture={barGestures}>
        <View style={styles.bar} accessibilityRole="tablist" onLayout={onBarLayout}>
          {travel > 0 && !screenReader ? (
            // Says the bar can be held. Decoration to a screen reader, for
            // which the drag is off.
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.handle}
            />
          ) : null}
          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.selector, { width: tabWidth }, selectorStyle]}
            />
          ) : null}
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            // Lit while the selector is slid over it, before it is opened.
            const lit = hoverIndex == null ? focused : hoverIndex === index;
            const options = descriptors[route.key]?.options ?? {};
            const label = typeof options.title === 'string' ? options.title : route.name;
            const spec = TAB_ICONS[route.name as TabName];
            const iconColor = lit ? c.accent : c.textSubtle;
            const showPhoto = route.name === 'profile' && avatarUri;

            const onPress = () => {
              if (draggedThisTouch.current) return;
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            };
            const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });

            return (
              <Pressable
                key={route.key}
                onPressIn={() => {
                  draggedThisTouch.current = false;
                }}
                onPress={onPress}
                onLongPress={onLongPress}
                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                aria-selected={focused}
                accessibilityLabel={label}
              >
                {showPhoto ? (
                  <View style={[styles.photoRing, lit && { borderColor: c.accent }]}>
                    <Image source={{ uri: avatarUri }} style={styles.photo} accessibilityIgnoresInvertColors />
                  </View>
                ) : spec ? (
                  <TabIcon spec={spec} color={iconColor} knockColor={c.surface} selected={lit} />
                ) : null}
                <Text
                  style={[styles.label, { color: lit ? c.text : c.textSubtle, fontFamily: lit ? font.bold : font.semibold }]}
                  numberOfLines={1}
                  // Scales with the system size, capped so the label still fits
                  // the pill's fixed height.
                  maxFontSizeMultiplier={1.3}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

/**
 * Whether VoiceOver or TalkBack is on, kept current while the app is open.
 *
 * Starts false: the drag is only switched off once the answer arrives, which
 * is before anyone can have held the bar for long enough to pick it up.
 *
 * Always false on web. A browser cannot tell, and react-native-web answers
 * true unconditionally, which would turn the drag off for everyone; a screen
 * reader there moves through the tabs by keyboard or cursor, not by dragging.
 */
function useScreenReaderEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((on) => live && setEnabled(on))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setEnabled);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return enabled;
}

const useStyles = makeStyles((c) => ({
  dock: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
  bar: {
    flexDirection: 'row',
    gap: TAB_GAP,
    height: BAR_HEIGHT,
    padding: BAR_PADDING,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.surface,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: (BAR_HEIGHT - BAR_PADDING * 2) / 2,
  },
  // Sits behind the tabs, inside the padding, and slides between them.
  selector: {
    position: 'absolute',
    top: BAR_PADDING,
    bottom: BAR_PADDING,
    left: BAR_PADDING,
    borderRadius: (BAR_HEIGHT - BAR_PADDING * 2) / 2,
    backgroundColor: tint(c.accent, 0.16),
  },
  pressed: {
    opacity: 0.7,
  },
  handle: {
    position: 'absolute',
    top: 4,
    left: '50%',
    marginLeft: -12,
    width: 24,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: c.borderStrong,
  },
  tipWrap: {
    position: 'absolute',
    bottom: BAR_HEIGHT + 6,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  // Ink on ink-coloured ground, the inverse of the page, so it reads as a
  // passing note rather than part of the screen.
  tip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: c.text,
  },
  tipText: {
    ...type.label,
    color: c.bg,
  },
  tipArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: c.text,
  },
  // 10 is the app's smallest text size (DESIGN.md); the icon carries the tab.
  label: {
    ...type.micro,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0,
  },
  photoRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.surfaceAlt,
  },
}));
