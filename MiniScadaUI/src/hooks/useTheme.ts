import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

function getEffectiveTheme(): ThemeMode {
    if (typeof document === 'undefined') return 'light';
    const currentAttr = document.documentElement.getAttribute('data-theme');
    if (currentAttr === 'dark' || currentAttr === 'light') {
        return currentAttr;
    }
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
    }
    return 'light';
}

function applyThemeToDom(theme: ThemeMode): void {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        metaTheme.setAttribute('content', theme === 'dark' ? '#0b0a0f' : '#ffffff');
    }
}

export function useTheme() {
    const [theme, setThemeState] = useState<ThemeMode>(() => getEffectiveTheme());

    useEffect(() => {
        applyThemeToDom(theme);
    }, [theme]);

    const toggleTheme = useCallback(() => {
        setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
    }, []);

    const setTheme = useCallback((nextTheme: ThemeMode) => {
        setThemeState(nextTheme);
    }, []);

    return {
        theme,
        toggleTheme,
        setTheme,
    };
}
