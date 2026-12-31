export type HistorySnapshot<T> = {
  past: T[];
  present: T;
  future: T[];
  maxSteps: number;
};

export function createHistory<T>(initial: T, maxSteps = 80): HistorySnapshot<T> {
  return { past: [], present: initial, future: [], maxSteps };
}

export function pushHistory<T>(h: HistorySnapshot<T>, next: T): HistorySnapshot<T> {
  const past = h.past.length >= h.maxSteps ? [...h.past.slice(h.past.length - h.maxSteps + 1), h.present] : [...h.past, h.present];
  return {
    past,
    present: next,
    future: [],
    maxSteps: h.maxSteps,
  };
}

export function undoHistory<T>(h: HistorySnapshot<T>): { history: HistorySnapshot<T>; changed: boolean } {
  if (h.past.length === 0) return { history: h, changed: false };
  const previous = h.past[h.past.length - 1];
  const past = h.past.slice(0, h.past.length - 1);
  return {
    history: {
      past,
      present: previous,
      future: [h.present, ...h.future],
      maxSteps: h.maxSteps,
    },
    changed: true,
  };
}

export function redoHistory<T>(h: HistorySnapshot<T>): { history: HistorySnapshot<T>; changed: boolean } {
  if (h.future.length === 0) return { history: h, changed: false };
  const next = h.future[0];
  const future = h.future.slice(1);
  return {
    history: {
      past: [...h.past, h.present],
      present: next,
      future,
      maxSteps: h.maxSteps,
    },
    changed: true,
  };
}

export function canUndo<T>(h: HistorySnapshot<T>): boolean {
  return h.past.length > 0;
}

export function canRedo<T>(h: HistorySnapshot<T>): boolean {
  return h.future.length > 0;
}
