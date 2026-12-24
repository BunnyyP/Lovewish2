import { useState, useEffect, useCallback } from 'react';

export interface AppRouteState {
  pathname: string;
  search: string;
  query: URLSearchParams;
}

export interface LovewishHistoryState {
  lovewishNavDepth?: number;
  lovewishFrom?: string;
  lovewishSceneId?: string;
  historyParam?: string;
  [key: string]: unknown;
}

function getWindowLocation(): AppRouteState {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '', query: new URLSearchParams() };
  }
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
    query: new URLSearchParams(window.location.search || ''),
  };
}

function getCurrentFullPath(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;
}

export function getHistoryState(): LovewishHistoryState {
  if (typeof window === 'undefined') return {};
  const raw = window.history.state;
  return raw && typeof raw === 'object' ? (raw as LovewishHistoryState) : {};
}

/**
 * Safely merges metadata into the current history entry without erasing
 * router tracking fields (lovewishNavDepth, lovewishFrom) or scene state.
 */
export function mergeHistoryState(patch: LovewishHistoryState, url?: string): void {
  if (typeof window === 'undefined') return;
  const nextState: LovewishHistoryState = { ...getHistoryState(), ...patch };
  const targetUrl = url ?? getCurrentFullPath();
  window.history.replaceState(nextState, '', targetUrl);
}

/**
 * Pushes metadata as a new history entry while preserving depth tracking
 * so mobile physical/browser Back returns to the exact previous in-site screen.
 */
export function pushHistoryState(patch: LovewishHistoryState, url: string): void {
  if (typeof window === 'undefined') return;
  const prevState = getHistoryState();
  const prevDepth = typeof prevState.lovewishNavDepth === 'number' ? prevState.lovewishNavDepth : 0;
  const nextState: LovewishHistoryState = {
    ...prevState,
    ...patch,
    lovewishNavDepth: prevDepth + 1,
    lovewishFrom: getCurrentFullPath(),
  };
  window.history.pushState(nextState, '', url);
}

export function canGoBackInSite(): boolean {
  if (typeof window === 'undefined') return false;
  const state = getHistoryState();
  return typeof state.lovewishNavDepth === 'number' && state.lovewishNavDepth > 0;
}

export function navigateTo(path: string, replace = false) {
  if (typeof window === 'undefined') return;

  const currentFull = getCurrentFullPath();
  const resolvedUrl = (() => {
    try {
      const u = new URL(path, window.location.origin);
      return `${u.pathname}${u.search}${u.hash}`;
    } catch {
      return path;
    }
  })();

  // Avoid duplicate consecutive history entries when navigating to the active URL
  if (!replace && resolvedUrl === currentFull) {
    window.dispatchEvent(new Event('lovewish:navigate'));
    return;
  }

  const prevState = getHistoryState();
  const prevDepth = typeof prevState.lovewishNavDepth === 'number' ? prevState.lovewishNavDepth : 0;

  if (replace) {
    const nextState: LovewishHistoryState = {
      ...prevState,
      lovewishNavDepth: prevDepth,
      lovewishFrom: prevState.lovewishFrom,
      lovewishSceneId: undefined,
      historyParam: undefined,
    };
    window.history.replaceState(nextState, '', resolvedUrl);
  } else {
    const nextState: LovewishHistoryState = {
      lovewishNavDepth: prevDepth + 1,
      lovewishFrom: currentFull,
    };
    window.history.pushState(nextState, '', resolvedUrl);
  }

  window.dispatchEvent(new Event('lovewish:navigate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Navigates cleanly back to the previous in-site screen (matching Android/browser Back)
 * whenever this tab has real in-site history. Falls back safely on direct deep links.
 */
export function navigateBack(fallbackPath = '/') {
  if (typeof window === 'undefined') return;
  if (canGoBackInSite()) {
    window.history.back();
    return;
  }
  const from = getHistoryState().lovewishFrom;
  if (typeof from === 'string' && from.startsWith('/') && from !== getCurrentFullPath()) {
    navigateTo(from, true);
    return;
  }
  navigateTo(fallbackPath, true);
}

export function useAppRoute(): AppRouteState & {
  navigate: (path: string, replace?: boolean) => void;
  goBack: (fallbackPath?: string) => void;
} {
  const [route, setRoute] = useState<AppRouteState>(() => getWindowLocation());

  useEffect(() => {
    const sync = () => setRoute(getWindowLocation());
    window.addEventListener('popstate', sync);
    window.addEventListener('lovewish:navigate', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('lovewish:navigate', sync);
    };
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    navigateTo(path, replace);
  }, []);

  const goBack = useCallback((fallbackPath = '/') => {
    navigateBack(fallbackPath);
  }, []);

  return { ...route, navigate, goBack };
}
