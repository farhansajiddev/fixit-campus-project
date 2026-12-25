// hooks.js: reusable React hooks.
import { useEffect, useState } from "react";

/** Returns `value` only after it has stopped changing for `delay` ms (used for the search box). */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** useState that is remembered in localStorage. Only for non-sensitive view preferences. */
export function useStoredState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : JSON.parse(saved);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage blocked: not important
    }
  }, [key, value]);
  return [value, setValue];
}
