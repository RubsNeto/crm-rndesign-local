import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cx } from "./cx";

/** Extracted from RN commerce/sliding-pill.tsx. Measures the actual selected control. */
export function RnSlidingPill({ watch, className }: { watch: unknown; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 });
  useEffect(() => {
    const container = ref.current?.parentElement;
    if (!container) return;
    let live = true;
    const measure = () => {
      if (!live) return;
      const active = container.querySelector<HTMLElement>('[data-pill-active="true"]');
      if (!active) { setStyle({ opacity: 0 }); return; }
      const c = container.getBoundingClientRect(), b = active.getBoundingClientRect();
      const next = { transform: `translate(${b.left - c.left - container.clientLeft + container.scrollLeft}px, ${b.top - c.top - container.clientTop + container.scrollTop}px)`, width: b.width, height: b.height, opacity: 1 };
      setStyle((previous) => previous.transform === next.transform && previous.width === next.width && previous.height === next.height && previous.opacity === 1 ? previous : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    container.querySelectorAll("[data-pill-active]").forEach((element) => observer.observe(element));
    document.fonts?.ready.then(measure).catch(() => {});
    window.addEventListener("resize", measure);
    return () => { live = false; observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [watch]);
  return <span ref={ref} className={cx("rn-commerce-pill", className)} data-ready={style.opacity === 1 || undefined} style={style} aria-hidden="true" />;
}
