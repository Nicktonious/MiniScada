import type { ReactNode } from 'react';
import type { AppTabId } from '../../constants/navigation';
import NavBar, { type INavBarProps } from '../NavBar/NavBar';
import styles from './Layout.module.css';

export interface ILayoutProps<T extends string = AppTabId> extends INavBarProps<T> {
    /** Опциональная полная замена верхней шапки (композиция вместо жесткого проброса пропсов) */
    readonly header?: ReactNode;
    /** Контент активного экрана */
    readonly children?: ReactNode;
}

/**
 * Базовый компонент каркаса приложения (Layout) с верхней панелью навигации.
 * Поддерживает как передачу пропсов навигации (`...navProps`, включая `headerActions` и `tabs`),
 * так и передачу кастомного заголовка через слот `header`.
 */
export default function Layout<T extends string = AppTabId>({
    header,
    children,
    ...navProps
}: ILayoutProps<T>) {
    return (
        <div className={styles.wrapper}>
            {header ?? <NavBar {...navProps} />}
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
