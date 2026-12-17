import { useState, useEffect, useCallback } from 'react';

export interface AppRouteState {
  pathname: string;
  search: string;
  query: URLSearchParams;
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

export function navigateTo(path: string, replace = false) {
  if (typeof window === 'undefined') return;
  if (replace) {
    window.history.replaceState({}, '', path);
  } else {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new Event('lovewish:navigate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function useAppRoute(): AppRouteState & { navigate: (path: string, replace?: boolean) => void } {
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

  return { ...route, navigate };
}
