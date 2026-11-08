import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './AppShellLayout.module.css';

export interface AppShellLayoutProps {
    /** Боковая панель приложения (Sidebar) */
    readonly sidebar: ReactNode;
    /** Верхняя панель управления (TopBar / NavBar) */
    readonly topBar?: ReactNode;
    /** Основная рабочая область контента */
    readonly children: ReactNode;
    /** Подвал страницы (по умолчанию стандартный футер MiniScada) */
    readonly footer?: ReactNode;
    readonly className?: string;
}

/**
 * Базовый каркас приложения (AppShell), обеспечивающий правильное расположение
 * боковой панели, верхней панели действий, основного содержимого и подвала.
 */
export function AppShellLayout({
    sidebar,
    topBar,
    children,
    footer,
    className,
}: AppShellLayoutProps) {
    return (
        <div className={cn(styles.wrapper, className)}>
            {sidebar}
            <div className={styles.contentColumn}>
                {topBar}
                <main className={styles.main}>{children}</main>
                {footer !== undefined ? (
                    footer
                ) : (
                    <footer className={styles.footer}>
                        <div className={styles.footerInner}>
                            <span>MiniScada Industrial Interface</span>
                            <span className={styles.footerNote}>React 19 • Modbus TCP/RTU</span>
                        </div>
                    </footer>
                )}
            </div>
        </div>
    );
}

export default AppShellLayout;
