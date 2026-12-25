import { useEffect, useState } from "react";

/** One of `choices`, kept on this device under `key`; `fallback` on the server and in the first render. */
export function useStoredChoice<T extends string | number>(key: string, choices: readonly T[], fallback: T): [T, (next: T) => void] {
  const [value, setValue] = useState(fallback);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const stored = choices.find((c) => String(c) === raw);
      // Reading the device's storage after mount (server and first client render agree) is a response to external state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored !== undefined) setValue(stored);
    } catch {
      /* storage blocked: keep the default */
    }
    // `choices` is a constant at each call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const choose = (next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  };
  return [value, choose];
}
