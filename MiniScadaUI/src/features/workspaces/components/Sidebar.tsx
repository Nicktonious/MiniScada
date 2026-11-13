import { useState } from 'react';
import { DEFAULT_NAV_TABS, type AppTabId } from '../../../constants/navigation';
import { cn } from '../../../utils/cn';
import { SidebarLayout } from '../../../components/layout';
import ConnectionStatusBadge from './ConnectionStatusBadge';
import { TabIcon } from './SidebarIcons';
import styles from './Sidebar.module.css';

export interface ISidebarProps {
    /** Идентификатор текущей активной вкладки */
    readonly activeTab?: AppTabId;
    /** Колбэк смены вкладки */
    readonly onTabChange?: (tabId: AppTabId) => void;
}

/**
 * Боковая панель навигации (Sidebar) с возможностью сворачивания для экономии пространства.
 */
export function Sidebar({ activeTab = 'devices', onTabChange }: ISidebarProps) {
    const [isCollapsed, setIsCollapsed] = useState(false);

    const handleTabClick = (tabId: AppTabId) => {
        onTabChange?.(tabId);
    };

    const header = (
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
    );

    const nav = (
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
                        <span className={styles.tabIcon}>
                            <TabIcon tabId={tab.id} />
                        </span>
                        {!isCollapsed && (
                            <span className={styles.tabLabel}>{tab.label}</span>
                        )}
                    </button>
                );
            })}
        </nav>
    );

    const footerSlot = <ConnectionStatusBadge compact={isCollapsed} />;

    return (
        <SidebarLayout
            header={header}
            nav={nav}
            footerSlot={footerSlot}
            isCollapsed={isCollapsed}
        />
    );
}

export default Sidebar;
