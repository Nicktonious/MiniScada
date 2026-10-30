import { useState, type ReactNode } from 'react';
import { DEFAULT_NAV_TABS, type AppTabId } from '../../constants/navigation';
import { cn } from '../../utils/cn';
import ConnectionStatusBadge from '../NavBar/ConnectionStatusBadge';
import styles from './Sidebar.module.css';

export interface ISidebarProps {
    /** Идентификатор текущей активной вкладки */
    readonly activeTab?: AppTabId;
    /** Колбэк смены вкладки */
    readonly onTabChange?: (tabId: AppTabId) => void;
}

function getTabIcon(tabId: AppTabId): ReactNode {
    switch (tabId) {
        case 'devices':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <rect
                        x="2"
                        y="3"
                        width="20"
                        height="7"
                        rx="2"
                    />
                    <rect
                        x="2"
                        y="14"
                        width="20"
                        height="7"
                        rx="2"
                    />
                    <line
                        x1="6"
                        y1="6.5"
                        x2="6.01"
                        y2="6.5"
                    />
                    <line
                        x1="6"
                        y1="17.5"
                        x2="6.01"
                        y2="17.5"
                    />
                </svg>
            );
        case 'channels':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
            );
        case 'twins':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                    <line
                        x1="12"
                        y1="22.08"
                        x2="12"
                        y2="12"
                    />
                </svg>
            );
        case 'monitoring':
            return (
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M3 3v18h18" />
                    <path d="m19 9-5 5-4-4-3 3" />
                </svg>
            );
    }
}

/**
 * Боковая панель навигации (Sidebar) с возможностью сворачивания для экономии пространства.
 */
export function Sidebar({ activeTab = 'devices', onTabChange }: ISidebarProps) {
    const [isCollapsed, setIsCollapsed] = useState(false);

    const handleTabClick = (tabId: AppTabId) => {
        onTabChange?.(tabId);
    };

    return (
        <aside
            className={cn(styles.sidebar, isCollapsed && styles.sidebarCollapsed)}
            aria-label="Боковая панель навигации"
        >
            <div className={styles.topSection}>
                <div className={styles.brandHeader}>
                    {!isCollapsed && (
                        <button
                            type="button"
                            className={styles.brand}
                            onClick={() => handleTabClick('devices')}
                        >
                            <span
                                className={styles.logoDot}
                                aria-hidden="true"
                            />
                            <span>MiniScada</span>
                            <span className={styles.brandSub}>v1.0</span>
                        </button>
                    )}

                    <button
                        type="button"
                        className={styles.collapseBtn}
                        onClick={() => setIsCollapsed((prev) => !prev)}
                        aria-expanded={!isCollapsed}
                        aria-label={
                            isCollapsed ? 'Развернуть боковую панель' : 'Свернуть боковую панель'
                        }
                        title={
                            isCollapsed ? 'Развернуть боковую панель' : 'Свернуть боковую панель'
                        }
                    >
                        {isCollapsed ? '»' : '«'}
                    </button>
                </div>

                <nav
                    className={styles.nav}
                    role="tablist"
                    aria-orientation="vertical"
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
                                title={tab.label}
                                className={cn(styles.tabBtn, isActive && styles.tabBtnActive)}
                                onClick={() => handleTabClick(tab.id)}
                            >
                                <span className={styles.tabIcon}>{getTabIcon(tab.id)}</span>
                                {!isCollapsed && (
                                    <span className={styles.tabLabel}>{tab.label}</span>
                                )}
                            </button>
                        );
                    })}
                </nav>
            </div>

            <div className={styles.bottomSection}>
                <ConnectionStatusBadge compact={isCollapsed} />
            </div>
        </aside>
    );
}

export default Sidebar;
