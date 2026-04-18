import { useState, useEffect, useCallback } from "react";

const STORAGE_KEY = "enawii_favorites";
const RECENTS_KEY = "enawii_recents";
const MAX_RECENTS = 20;

function readSet(key: string): Set<number> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as number[]);
  } catch {
    return new Set();
  }
}

function writeSet(key: string, set: Set<number>) {
  localStorage.setItem(key, JSON.stringify(Array.from(set)));
}

function readList(key: string): number[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: number[]) {
  localStorage.setItem(key, JSON.stringify(list));
}

export function useFavorites() {
  const [favorites, setFavoritesState] = useState<Set<number>>(() => readSet(STORAGE_KEY));

  const toggle = useCallback((streamId: number) => {
    setFavoritesState((prev) => {
      const next = new Set(prev);
      if (next.has(streamId)) {
        next.delete(streamId);
      } else {
        next.add(streamId);
      }
      writeSet(STORAGE_KEY, next);
      return next;
    });
  }, []);

  const isFavorite = useCallback(
    (streamId: number) => favorites.has(streamId),
    [favorites]
  );

  return { favorites, toggle, isFavorite };
}

export function useRecents() {
  const [recents, setRecentsState] = useState<number[]>(() => readList(RECENTS_KEY));

  const push = useCallback((streamId: number) => {
    setRecentsState((prev) => {
      const filtered = prev.filter((id) => id !== streamId);
      const next = [streamId, ...filtered].slice(0, MAX_RECENTS);
      writeList(RECENTS_KEY, next);
      return next;
    });
  }, []);

  return { recents, push };
}
