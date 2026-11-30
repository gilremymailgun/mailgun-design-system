import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

/** useState that survives reloads within the browser session (sessionStorage). Falls back to memory if storage is unavailable. */
export const useSessionState = <T,>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] => {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.sessionStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable: keep state in memory only */
    }
  }, [key, value]);
  return [value, setValue];
};
