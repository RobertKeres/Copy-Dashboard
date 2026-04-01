import { useLayoutEffect, useState, type RefObject } from "react";

export type AutoFitMode = "nested" | "self";

const ABSOLUTE_MIN_PX = 12;

export type AutoFitResult = {
  fontSize: number;
  /** True only when font is at the minimum and content still overflows (show scroll). */
  allowScroll: boolean;
};

type Options = {
  mode?: AutoFitMode;
  /** Smallest font size before scrolling; never below 12. */
  min?: number;
  max?: number;
  /** Pixel slack for rounding / scrollbars */
  epsilon?: number;
  /** When false, skip measurement (keeps last computed size). */
  enabled?: boolean;
};

/**
 * Finds the largest font size so content fits the box. Font never goes below 12px.
 * If content still overflows at 12px, use 12px and set allowScroll so the host can use overflow: auto.
 * Otherwise use overflow: hidden so scrollbars do not appear while text is still shrinking to fit.
 */
export function useAutoFitFontSize(
  containerRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  contentKey: string,
  boxW: number,
  boxH: number,
  options?: Options
): AutoFitResult {
  const mode = options?.mode ?? "nested";
  const min = Math.max(ABSOLUTE_MIN_PX, options?.min ?? ABSOLUTE_MIN_PX);
  const maxCap = options?.max ?? 160;
  const epsilon = options?.epsilon ?? 2;
  const enabled = options?.enabled ?? true;
  const [result, setResult] = useState<AutoFitResult>({
    fontSize: min,
    allowScroll: false,
  });

  useLayoutEffect(() => {
    if (!enabled) return;

    const ro = new ResizeObserver(() => {
      runCompute();
    });

    const runCompute = () => {
      ro.disconnect();
      try {
        const content = contentRef.current;
        const container = containerRef.current;
        if (!content) return;
        if (mode === "nested" && !container) return;

        const el = content;

        const finish = (nextRaw: number, allowScroll: boolean) => {
          const rounded = Math.round(nextRaw * 10) / 10;
          el.style.fontSize = `${rounded}px`;
          setResult({ fontSize: rounded, allowScroll });
        };

        if (mode === "self") {
          const cw = el.clientWidth;
          const ch = el.clientHeight;
          if (cw < 8 || ch < 8) return;

          const maxSize = Math.min(
            maxCap,
            Math.max(min + 0.5, Math.min(cw, ch) * 0.55)
          );

          const fitsAt = (px: number): boolean => {
            el.style.fontSize = `${px}px`;
            void el.offsetHeight;
            return (
              el.scrollHeight <= ch + epsilon && el.scrollWidth <= cw + epsilon
            );
          };

          el.style.fontSize = `${min}px`;
          void el.offsetHeight;

          let next: number;
          let allowScroll: boolean;

          if (fitsAt(maxSize)) {
            next = maxSize;
            allowScroll = false;
          } else if (!fitsAt(min)) {
            next = min;
            allowScroll = true;
          } else {
            let lo = min;
            let hi = maxSize;
            for (let i = 0; i < 26; i++) {
              const mid = (lo + hi) / 2;
              if (fitsAt(mid)) lo = mid;
              else hi = mid;
            }
            next = lo;
            allowScroll = false;
          }

          finish(next, allowScroll);
          return;
        }

        const c = container!;
        const cs = getComputedStyle(c);
        const pl = parseFloat(cs.paddingLeft) || 0;
        const pr = parseFloat(cs.paddingRight) || 0;
        const pt = parseFloat(cs.paddingTop) || 0;
        const pb = parseFloat(cs.paddingBottom) || 0;
        const cw = Math.max(8, c.clientWidth - pl - pr);
        const ch = Math.max(8, c.clientHeight - pt - pb);

        const maxSize = Math.min(
          maxCap,
          Math.max(min + 0.5, Math.min(cw, ch) * 0.55)
        );

        const fitsAt = (px: number): boolean => {
          el.style.fontSize = `${px}px`;
          void el.offsetHeight;
          return (
            el.offsetHeight <= ch + epsilon && el.offsetWidth <= cw + epsilon
          );
        };

        el.style.fontSize = `${min}px`;
        void el.offsetHeight;

        let next: number;
        let allowScroll: boolean;

        if (fitsAt(maxSize)) {
          next = maxSize;
          allowScroll = false;
        } else if (!fitsAt(min)) {
          next = min;
          allowScroll = true;
        } else {
          let lo = min;
          let hi = maxSize;
          for (let i = 0; i < 26; i++) {
            const mid = (lo + hi) / 2;
            if (fitsAt(mid)) lo = mid;
            else hi = mid;
          }
          next = lo;
          allowScroll = false;
        }

        finish(next, allowScroll);
      } finally {
        const t =
          mode === "nested" && containerRef.current
            ? containerRef.current
            : contentRef.current;
        if (t) ro.observe(t);
      }
    };

    runCompute();

    return () => {
      ro.disconnect();
    };
  }, [enabled, mode, min, maxCap, epsilon, contentKey, boxW, boxH]);

  return result;
}
