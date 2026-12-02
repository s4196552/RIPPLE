import { useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { create } from 'zustand';
import { barForScroll } from './tabBarDock';

/**
 * Whether the floating tab bar has slid away for reading.
 *
 * The bar can be dragged up the screen, where it sits over the middle of every
 * list. So while a list scrolls down it gets out of the way, and it comes back
 * the moment the list scrolls up, stops, or another tab opens. The bar itself
 * decides whether to honour it: only while raised (at the bottom it covers
 * nothing), never with a screen reader on, never mid-drag.
 */
export const useTabBarVisibility = create<{ hidden: boolean; setHidden: (hidden: boolean) => void }>((set, get) => ({
  hidden: false,
  setHidden: (hidden) => {
    if (get().hidden !== hidden) set({ hidden });
  },
}));

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/** How long a still list waits before the bar comes back. */
const IDLE_MS = 900;

/**
 * Scroll props for a tab screen's list, so the bar slides away while it is
 * read. Spread them onto a ScrollView, FlatList or SectionList.
 */
export function useHideTabBarOnScroll() {
  const setHidden = useTabBarVisibility((s) => s.setHidden);
  // Where the list last decided a direction. Measured from here rather than
  // from the previous event, so a slow scroll that moves a point or two per
  // frame still adds up to a direction.
  const anchorY = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = () => setHidden(false);
  useEffect(
    () => () => {
      if (idle.current) clearTimeout(idle.current);
    },
    [],
  );
  return {
    scrollEventThrottle: 16,
    onScroll: (e: ScrollEvent) => {
      const y = e.nativeEvent.contentOffset.y;
      const next = barForScroll(anchorY.current, y);
      if (next) {
        anchorY.current = y;
        setHidden(next === 'hide');
      }
      // A list that goes still is being read or reached for, and a mouse
      // wheel or a fling may stop without a "scroll ended" event.
      if (idle.current) clearTimeout(idle.current);
      idle.current = setTimeout(show, IDLE_MS);
    },
    // A list that has stopped is being read, or reached for: the bar returns.
    onScrollEndDrag: (e: ScrollEvent) => {
      // A fling keeps moving; momentum end will bring the bar back.
      if (Math.abs(e.nativeEvent.velocity?.y ?? 0) < 0.1) show();
    },
    onMomentumScrollEnd: show,
  };
}
