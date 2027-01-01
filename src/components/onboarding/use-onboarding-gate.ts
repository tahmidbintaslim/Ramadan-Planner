import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "@tanstack/react-router";
import { needsOnboarding } from "@/lib/user-location";

export type GateDecision = "wait" | "clear" | "onboard";

const subscribeNoop = () => () => {};
const decide = (): GateDecision => (needsOnboarding() ? "onboard" : "clear");

/**
 * The Home's first-run gate. Starts as "wait" on the server and in the hydrating render (the device's choice is
 * only readable after mount), then resolves once: "clear" (show the Home and load its data) or "onboard" (go to
 * /welcome).
 */
export function useOnboardingGate(): GateDecision {
  const router = useRouter();
  // On a client navigation (not while hydrating) the device's choice is readable in the first render: a "clear"
  // then shows the Home (and its cached data) at once, with no skeleton frame.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [state, setState] = useState<GateDecision>(() => (mounted && decide() === "clear" ? "clear" : "wait"));
  const decided = useRef(state !== "wait");

  useEffect(() => {
    if (decided.current) return;
    decided.current = true;
    const next = decide();
    setState(next);
    if (next === "onboard") void router.navigate({ to: "/welcome", replace: true });
  }, [router]);

  return state;
}
