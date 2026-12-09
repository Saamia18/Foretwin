/** Training progress store, persisted in localStorage (inside try/catch: storage may be unavailable). */
import { create } from 'zustand';
import { completeLevel, dayKey, EMPTY_PROGRESS, parseProgress, recordAssessment, type AssessmentRecord, type Progress } from './progressRules';

const KEY = 'foretwin.progress';

function read(): Progress {
  try {
    return parseProgress(window.localStorage.getItem(KEY));
  } catch {
    return EMPTY_PROGRESS;
  }
}

function write(p: Progress) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: keep in memory only */
  }
}

interface ProgressState {
  progress: Progress;
  /** Records a finished assessment; returns the badge ids it newly earned. */
  recordShift: (rec: AssessmentRecord) => string[];
  completeLevel: (level: number) => void;
}

export const useProgress = create<ProgressState>((set, get) => ({
  progress: typeof window === 'undefined' ? EMPTY_PROGRESS : read(),
  recordShift: (rec) => {
    const before = get().progress;
    const next = recordAssessment(before, rec, dayKey(new Date()));
    set({ progress: next });
    write(next);
    return next.badges.filter((b) => !before.badges.includes(b));
  },
  completeLevel: (level) => {
    const next = completeLevel(get().progress, level, dayKey(new Date()));
    set({ progress: next });
    write(next);
  },
}));
