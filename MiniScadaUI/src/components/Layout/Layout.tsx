import type { ReactNode } from 'react';
import NavBar, { type INavBarProps } from '../NavBar/NavBar';
import Sidebar, { type ISidebarProps } from '../Sidebar/Sidebar';
import styles from './Layout.module.css';

export interface ILayoutProps extends ISidebarProps, INavBarProps {
    /** Контент активного экрана */
    readonly children?: ReactNode;
}

/**
 * Базовый компонент каркаса приложения (Layout) со сворачиваемой боковой панелью (Sidebar)
 * и верхней панелью действий (NavBar).
 */
export function Layout({
    children,
    activeTab,
    onTabChange,
    onOpenWorkspace,
    onSaveWorkspace,
}: ILayoutProps) {
    return (
        <div className={styles.wrapper}>
            <Sidebar
                activeTab={activeTab}
                onTabChange={onTabChange}
            />
            <div className={styles.contentColumn}>
                <NavBar
                    onOpenWorkspace={onOpenWorkspace}
                    onSaveWorkspace={onSaveWorkspace}
                />
                <main className={styles.main}>{children}</main>
                <footer className={styles.footer}>
                    <div className={styles.footerInner}>
                        <span>MiniScada Industrial Interface</span>
                        <span className={styles.footerNote}>React 19 • Modbus TCP/RTU</span>
                    </div>
                </footer>
            </div>
        </div>
    );
}

export default Layout;
