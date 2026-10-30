import type { ReactNode } from 'react';
import NavBar, { type INavBarProps } from '../NavBar/NavBar';
import styles from './Layout.module.css';

export interface ILayoutProps extends INavBarProps {
    /** Контент активного экрана */
    readonly children?: ReactNode;
}

/**
 * Базовый компонент каркаса приложения (Layout) с верхней панелью навигации.
 */
export default function Layout({ children, ...navProps }: ILayoutProps) {
    return (
        <div className={styles.wrapper}>
            <NavBar {...navProps} />
            <main className={styles.main}>{children}</main>
            <footer className={styles.footer}>
                <div className={styles.footerInner}>
                    <span>MiniScada Industrial Interface</span>
                    <span className={styles.footerNote}>React 19 • Modbus TCP/RTU</span>
                </div>
            </footer>
        </div>
    );
}
