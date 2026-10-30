import { DEFAULT_NAV_TABS, type AppTabId } from '../../constants/navigation';
import { cn } from '../../utils/cn';
import ConnectionStatusBadge from './ConnectionStatusBadge';
import styles from './NavBar.module.css';

export interface INavBarProps {
    /** Идентификатор текущей активной вкладки */
    readonly activeTab?: AppTabId;
    /** Колбэк смены вкладки */
    readonly onTabChange?: (tabId: AppTabId) => void;
}

/**
 * Панель навигации для переключения основных разделов приложения и отображения статуса SSE.
 */
export default function NavBar({
    activeTab = 'devices',
    onTabChange,
}: INavBarProps) {
    const handleTabClick = (tabId: AppTabId) => {
        onTabChange?.(tabId);
    };

    return (
        <header className={styles.header}>
            <div className={styles.inner}>
                <div
                    className={styles.brand}
                    onClick={() => handleTabClick('devices')}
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
                    {DEFAULT_NAV_TABS.map((tab) => {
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
                    <ConnectionStatusBadge />
                </div>
            </div>
        </header>
    );
}
