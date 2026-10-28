import type { ReactNode } from 'react';
import { DEFAULT_NAV_TABS, type AppTabId, type INavTab } from '../../constants/navigation';
import { cn } from '../../utils/cn';
import ConnectionStatusBadge from './ConnectionStatusBadge';
import styles from './NavBar.module.css';

export interface INavBarProps<T extends string = AppTabId> {
    /** Идентификатор текущей активной вкладки */
    readonly activeTab?: T;
    /** Колбэк смены вкладки */
    readonly onTabChange?: (tabId: T) => void;
    /** Список доступных вкладок навигации (по умолчанию DEFAULT_NAV_TABS) */
    readonly tabs?: readonly INavTab<T>[];
    /** Опциональный кастомный текст статуса системы */
    readonly systemStatus?: string;
    /** Слот для размещения дополнительных элементов управления в правой части шапки (например, выбор профиля) */
    readonly headerActions?: ReactNode;
}

/**
 * Панель навигации для переключения разделов приложения
 * со слотом расширения для элементов управления и индикатором статуса SSE.
 */
export default function NavBar<T extends string = AppTabId>({
    activeTab = 'devices' as T,
    onTabChange,
    tabs = DEFAULT_NAV_TABS as readonly INavTab<T>[],
    systemStatus,
    headerActions,
}: INavBarProps<T>) {
    const defaultTabId = (tabs[0]?.id ?? 'devices') as T;

    const handleTabClick = (tabId: T) => {
        if (typeof onTabChange === 'function') {
            try {
                onTabChange(tabId);
            } catch (err) {
                console.error('Ошибка при переключении вкладки навигации:', err);
            }
        }
    };

    return (
        <header className={styles.header}>
            <div className={styles.inner}>
                <div
                    className={styles.brand}
                    onClick={() => handleTabClick(defaultTabId)}
                >
                    <span
                        className={styles.logoDot}
                        aria-hidden="true"
                    />
                    <span>MiniScada</span>
                    <span className={styles.brandSub}>v1.0</span>
                </div>

                <nav
                    className={styles.nav}
                    role="tablist"
                    aria-label="Основные разделы системы"
                >
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                role="tab"
                                type="button"
                                aria-selected={isActive}
                                className={cn(styles.tabBtn, isActive && styles.tabBtnActive)}
                                onClick={() => handleTabClick(tab.id)}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </nav>

                <div className={styles.rightSection}>
                    {headerActions && <div className={styles.actionsSlot}>{headerActions}</div>}
                    <ConnectionStatusBadge systemStatus={systemStatus} />
                </div>
            </div>
        </header>
    );
}
