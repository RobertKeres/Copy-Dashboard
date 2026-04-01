import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CanvasAreaSize } from "@/utils/widgetPlacement";

export type { CanvasAreaSize };

const DashboardCanvasAreaContext = createContext<CanvasAreaSize>({
  width: 0,
  height: 0,
});

/** Measures the dashboard area so new widgets can be centered. Wraps canvas + bottom bar. */
export function DashboardCanvasAreaProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<CanvasAreaSize>({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ width: r.width, height: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <DashboardCanvasAreaContext.Provider value={size}>
      <div
        ref={ref}
        style={{
          height: "100%",
          width: "100%",
          position: "relative",
          minHeight: 0,
        }}
      >
        {children}
      </div>
    </DashboardCanvasAreaContext.Provider>
  );
}

export function useDashboardCanvasArea(): CanvasAreaSize {
  return useContext(DashboardCanvasAreaContext);
}
