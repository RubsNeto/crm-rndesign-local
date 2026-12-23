import { useEffect, useRef, useState } from "react";
import { useReducedMotionPreference } from "../hooks/useReducedMotionPreference";

/** RN commerce count-up: 900ms first entry, 400ms updates, cubic ease-out. */
export function useCommerceCount(target: number, delay = 0) {
  const reduced = useReducedMotionPreference();
  const to = Number.isFinite(target) ? target : 0;
  const [display, setDisplay] = useState(() => reduced ? to : 0);
  const current = useRef(display), first = useRef(true);
  useEffect(() => {
    if (reduced) { current.current = to; setDisplay(to); first.current = false; return; }
    const from = current.current, duration = first.current ? 900 : 400, wait = first.current ? delay : 0;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start - wait) / duration));
      current.current = from + (to - from) * (1 - (1 - progress) ** 3);
      setDisplay(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else first.current = false;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, reduced, delay]);
  return reduced ? to : display;
}
