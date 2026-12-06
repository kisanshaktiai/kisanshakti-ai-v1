import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

/**
 * The helper's small memory on this phone: whether its voice is off, which pages it has
 * already offered to explain, whether the first home tour is done, and which guide is running.
 */
interface HelperState {
  muted: boolean;
  seen: string[];
  homeTourDone: boolean;
  /** page key of the guide on screen right now (not persisted) */
  running: string | null;
  setMuted: (m: boolean) => void;
  markSeen: (key: string) => void;
  finishHomeTour: () => void;
  /** shows the home tour again the next time the home screen is open */
  replayHomeTour: () => void;
  start: (key: string) => void;
  stop: () => void;
}

export const useHelperStore = create<HelperState>()(
  persist(
    (set) => ({
      muted: false,
      seen: [],
      homeTourDone: false,
      running: null,
      setMuted: (muted) => set({ muted }),
      markSeen: (key) => set((s) => (s.seen.includes(key) ? s : { seen: [...s.seen, key] })),
      finishHomeTour: () => set((s) => ({ homeTourDone: true, seen: s.seen.includes('home') ? s.seen : [...s.seen, 'home'] })),
      replayHomeTour: () => set({ homeTourDone: false }),
      start: (running) => set({ running }),
      stop: () => set({ running: null }),
    }),
    {
      name: 'ks_helper_v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ muted: s.muted, seen: s.seen, homeTourDone: s.homeTourDone }),
    },
  ),
);
