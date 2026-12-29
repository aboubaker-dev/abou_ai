import { useEffect, useLayoutEffect } from 'react';
import type { ThemeMode } from '../types';

export function useTheme(mode: ThemeMode, accent: string) {
  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = mode === 'system' ? (media.matches ? 'dark' : 'light') : mode;
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [mode]);
  useEffect(() => { document.documentElement.style.setProperty('--accent', accent); }, [accent]);
}
