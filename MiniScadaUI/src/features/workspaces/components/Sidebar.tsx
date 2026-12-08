import { useState } from 'react';
import { DEFAULT_NAV_TABS, type AppTabId } from '../../../constants/navigation';
import { cn } from '../../../utils/cn';
import { SidebarLayout } from '../../../components/layout';
import { StatusBadge } from '../../../components/ui';
import { useIsConnected } from '../../../store/useTelemetryStore';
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
    const isConnected = useIsConnected();

    const handleTabClick = (tabId: AppTabId) => {
        onTabChange?.(tabId);
    };

    const header = (
        <div className={cn(styles.brandHeader, isCollapsed && styles.brandHeaderCollapsed)}>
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
            >
                {isCollapsed ? '→' : '←'}
            </button>
        </div>
    );

    const nav = (
        <nav
            className={styles.nav}
            aria-label="Вкладки системы"
        >
            {DEFAULT_NAV_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        className={cn(
                            styles.tabBtn,
                            isActive && styles.tabBtnActive,
                            isCollapsed && styles.tabBtnCollapsed,
                        )}
                        onClick={() => handleTabClick(tab.id)}
                        aria-current={isActive ? 'page' : undefined}
                        title={isCollapsed ? tab.label : undefined}
                    >
                        <span
                            className={styles.tabIcon}
                            aria-hidden="true"
                        >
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

    const footerSlot = (
        <div className={styles.footerWrapper}>
            <StatusBadge
                variant={isConnected ? 'online' : 'offline'}
                label={isCollapsed ? undefined : isConnected ? 'Система активна' : 'Связь потеряна'}
                tooltip={
                    isConnected
                        ? 'Соединение с SSE сервером активно'
                        : 'Нет подключения к серверу телеметрии'
                }
                showDot={true}
            />
        </div>
    );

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
