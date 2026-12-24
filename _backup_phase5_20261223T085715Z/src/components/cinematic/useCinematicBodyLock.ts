import { useEffect, useState } from 'react';

/**
 * Safely locks outer webpage scrolling while a full-screen cinematic greeting
 * stage is mounted. Restores the previous overflow values cleanly on unmount so
 * dashboards, marketing pages, and customizer views continue scrolling normally.
 */
export function useCinematicBodyLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [active]);
}

/**
 * Tracks whether the browser tab is hidden so heavy ambient animations or
 * timers can pause cleanly when the user switches apps or tabs.
 */
export function useDocumentHidden(): boolean {
  const [hidden, setHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisChange = () => {
      setHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  return hidden;
}
