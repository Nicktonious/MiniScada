import { useEffect, useRef, useState } from 'react';
import { cn } from '../../utils/cn';
import styles from './NavBar.module.css';

export interface INavBarProps {
    /** Колбэк выбора пункта «Открыть рабочее пространство» */
    readonly onOpenWorkspace?: () => void;
    /** Колбэк выбора пункта «Сохранить рабочее пространство» */
    readonly onSaveWorkspace?: () => void;
}

function getEffectiveTheme(): 'light' | 'dark' {
    if (typeof document === 'undefined') {
        return 'light';
    }
    const explicit = document.documentElement.getAttribute('data-theme');
    if (explicit === 'dark' || explicit === 'light') {
        return explicit;
    }
    if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ) {
        return 'dark';
    }
    return 'light';
}

function applyTheme(nextTheme: 'light' | 'dark'): void {
    if (typeof document === 'undefined') {
        return;
    }
    document.documentElement.setAttribute('data-theme', nextTheme);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
        meta.content = nextTheme;
    }
}

/**
 * Верхняя панель управления (на месте прежнего NavBar) с выпадающим меню
 * «Рабочее пространство» и кнопкой переключения темы оформления.
 */
export function NavBar({ onOpenWorkspace, onSaveWorkspace }: INavBarProps) {
    const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
    const [theme, setTheme] = useState<'light' | 'dark'>(() => getEffectiveTheme());
    const menuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isWorkspaceMenuOpen) {
            return;
        }

        const handleOutsideClick = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsWorkspaceMenuOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsWorkspaceMenuOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isWorkspaceMenuOpen]);

    const handleToggleTheme = () => {
        const nextTheme = theme === 'dark' ? 'light' : 'dark';
        setTheme(nextTheme);
        applyTheme(nextTheme);
    };

    return (
        <header className={styles.header}>
            <div className={styles.inner}>
                <div className={styles.leftActions}>
                    <div
                        className={styles.dropdownContainer}
                        ref={menuRef}
                    >
                        <button
                            type="button"
                            className={cn(
                                styles.toolbarBtn,
                                isWorkspaceMenuOpen && styles.toolbarBtnActive,
                            )}
                            aria-haspopup="menu"
                            aria-expanded={isWorkspaceMenuOpen}
                            onClick={() => setIsWorkspaceMenuOpen((prev) => !prev)}
                        >
                            <span>Рабочее пространство</span>
                            <span
                                className={cn(
                                    styles.chevron,
                                    isWorkspaceMenuOpen && styles.chevronOpen,
                                )}
                                aria-hidden="true"
                            >
                                ▾
                            </span>
                        </button>

                        {isWorkspaceMenuOpen && (
                            <div
                                className={styles.dropdownMenu}
                                role="menu"
                                aria-label="Меню рабочего пространства"
                            >
                                <button
                                    type="button"
                                    role="menuitem"
                                    className={styles.dropdownItem}
                                    onClick={() => {
                                        setIsWorkspaceMenuOpen(false);
                                        onOpenWorkspace?.();
                                    }}
                                >
                                    Открыть рабочее пространство
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    className={styles.dropdownItem}
                                    onClick={() => {
                                        setIsWorkspaceMenuOpen(false);
                                        onSaveWorkspace?.();
                                    }}
                                >
                                    Сохранить рабочее пространство
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                <div className={styles.rightActions}>
                    <button
                        type="button"
                        className={styles.toolbarBtn}
                        onClick={handleToggleTheme}
                        title={
                            theme === 'dark'
                                ? 'Переключить на светлую тему'
                                : 'Переключить на темную тему'
                        }
                    >
                        <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
                        <span>Сменить тему</span>
                    </button>
                </div>
            </div>
        </header>
    );
}

export default NavBar;
