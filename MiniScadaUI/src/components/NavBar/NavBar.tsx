import { useEffect, useRef, useState } from 'react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { cn } from '../../utils/cn';
import { OpenWorkspaceModal, SaveWorkspaceModal } from '../Workspaces';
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
 * Верхняя панель управления с выпадающим меню «Рабочее пространство»
 * и кнопкой переключения темы оформления.
 */
export function NavBar({ onOpenWorkspace, onSaveWorkspace }: INavBarProps) {
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);

    const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
    const [isOpenModalOpen, setIsOpenModalOpen] = useState(false);
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [saveModalMode, setSaveModalMode] = useState<'update' | 'create_new'>('update');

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

    const handleTriggerOpen = () => {
        setIsWorkspaceMenuOpen(false);
        setIsOpenModalOpen(true);
        onOpenWorkspace?.();
    };

    const handleTriggerSave = (mode: 'update' | 'create_new') => {
        setIsWorkspaceMenuOpen(false);
        setSaveModalMode(mode);
        setIsSaveModalOpen(true);
        onSaveWorkspace?.();
    };

    const workspaceDisplayText = activeWorkspace
        ? activeWorkspace.name
        : 'Черновик (не сохранено)';

    return (
        <>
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
                                <span>Пространство:</span>
                                <span className={styles.workspaceName} title={workspaceDisplayText}>
                                    {workspaceDisplayText}
                                </span>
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
                                    aria-label="Меню управления рабочим пространством"
                                >
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className={styles.dropdownItem}
                                        onClick={handleTriggerOpen}
                                    >
                                        Открыть рабочее пространство…
                                    </button>

                                    <div className={styles.menuDivider} />

                                    {activeWorkspace ? (
                                        <>
                                            <button
                                                type="button"
                                                role="menuitem"
                                                className={styles.dropdownItem}
                                                onClick={() => handleTriggerSave('update')}
                                            >
                                                Сохранить изменения
                                            </button>
                                            <button
                                                type="button"
                                                role="menuitem"
                                                className={styles.dropdownItem}
                                                onClick={() => handleTriggerSave('create_new')}
                                            >
                                                Сохранить как новое…
                                            </button>
                                        </>
                                    ) : (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className={styles.dropdownItem}
                                            onClick={() => handleTriggerSave('create_new')}
                                        >
                                            Сохранить рабочее пространство…
                                        </button>
                                    )}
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

            <OpenWorkspaceModal
                isOpen={isOpenModalOpen}
                onClose={() => setIsOpenModalOpen(false)}
                onOpenSaveCurrent={() => {
                    setIsOpenModalOpen(false);
                    setSaveModalMode('create_new');
                    setIsSaveModalOpen(true);
                }}
            />

            <SaveWorkspaceModal
                isOpen={isSaveModalOpen}
                initialMode={saveModalMode}
                onClose={() => setIsSaveModalOpen(false)}
            />
        </>
    );
}

export default NavBar;
