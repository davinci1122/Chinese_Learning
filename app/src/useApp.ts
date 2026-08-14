import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Word, WordData } from './types';
import { pickDaily, todayStr, yesterdayStr } from './daily';

interface Progress {
  mastered: string[];
  streak: number;
  lastStudied: string | null;
  history: string[];
  today: { date: string; ids: string[] } | null;
}

const KEY = 'cn-words-progress';
const EMPTY: Progress = { mastered: [], streak: 0, lastStudied: null, history: [], today: null };

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function useApp() {
  const [words, setWords] = useState<Word[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<Progress>(load);
  const today = todayStr();

  useEffect(() => {
    fetch(import.meta.env.BASE_URL + 'words.json')
      .then((r) => r.json() as Promise<WordData>)
      .then((d) => {
        setWords(d.words);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(progress));
  }, [progress]);

  const mastered = useMemo(() => new Set(progress.mastered), [progress.mastered]);

  // Resolve today's picks (regenerate when the day changes or words load).
  const todayIds = useMemo(() => {
    if (progress.today?.date === today) return progress.today.ids;
    if (!words.length) return [];
    return pickDaily(words, mastered, today);
  }, [progress.today, today, words, mastered]);

  // Persist freshly generated picks.
  useEffect(() => {
    if (words.length && progress.today?.date !== today && todayIds.length) {
      setProgress((p) => ({ ...p, today: { date: today, ids: todayIds } }));
    }
  }, [words, today, todayIds, progress.today]);

  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const todayWords = todayIds.map((id) => byId.get(id)).filter(Boolean) as Word[];

  const markStudiedToday = useCallback((p: Progress): Progress => {
    if (p.lastStudied === today) return p;
    const streak = p.lastStudied === yesterdayStr() ? p.streak + 1 : 1;
    const history = p.history.includes(today) ? p.history : [...p.history, today];
    return { ...p, streak, lastStudied: today, history };
  }, [today]);

  const toggleMastered = useCallback(
    (id: string) => {
      setProgress((p) => {
        const has = p.mastered.includes(id);
        const masteredNext = has ? p.mastered.filter((x) => x !== id) : [...p.mastered, id];
        const base = { ...p, mastered: masteredNext };
        return has ? base : markStudiedToday(base);
      });
    },
    [markStudiedToday],
  );

  return {
    loading,
    words,
    todayWords,
    mastered,
    streak: progress.streak,
    studiedToday: progress.lastStudied === today,
    toggleMastered,
  };
}
