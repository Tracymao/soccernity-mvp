// CH-H43: lets a page that scrolls an inner element (not the window) tell the back-to-top arrow
// which element to watch and scroll. No page needs this today (see docs/web-shell-components.md);
// it is here so the first one that does can opt in without touching the shell:
//
//   const panelRef = useRef<HTMLDivElement>(null);
//   useBackToTopScrollTarget(panelRef);
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";

interface ScrollTargetContextValue {
  target: HTMLElement | null;
  setTarget: (element: HTMLElement | null) => void;
}

const ScrollTargetContext = createContext<ScrollTargetContextValue | null>(null);

export function BackToTopScrollProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ target, setTarget }), [target]);
  return <ScrollTargetContext.Provider value={value}>{children}</ScrollTargetContext.Provider>;
}

/** The inner scroll element a page registered, or null when the window scrolls. */
export function useBackToTopTarget(): HTMLElement | null {
  return useContext(ScrollTargetContext)?.target ?? null;
}

/** Call from a page whose content scrolls inside `ref` instead of the window. */
export function useBackToTopScrollTarget(ref: RefObject<HTMLElement | null>): void {
  const context = useContext(ScrollTargetContext);
  const setTarget = context?.setTarget;
  useEffect(() => {
    if (!setTarget) return;
    setTarget(ref.current);
    return () => setTarget(null);
  }, [ref, setTarget]);
}
