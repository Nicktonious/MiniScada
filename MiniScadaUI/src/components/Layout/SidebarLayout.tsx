import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './SidebarLayout.module.css';

export interface SidebarLayoutProps {
    /** Верхняя брендовая область / кнопка сворачивания */
    readonly header: ReactNode;
    /** Список навигационных ссылок / вкладок */
    readonly nav: ReactNode;
    /** Нижняя область (например, статус связи) */
    readonly footerSlot?: ReactNode;
    /** Свернута ли боковая панель */
    readonly isCollapsed?: boolean;
    readonly className?: string;
}

/**
 * Презентационный макет боковой панели навигации (SidebarLayout).
 */
export function SidebarLayout({
    header,
    nav,
    footerSlot,
    isCollapsed = false,
    className,
}: SidebarLayoutProps) {
    return (
        <aside
            className={cn(styles.sidebar, isCollapsed && styles.sidebarCollapsed, className)}
            aria-label="Боковая панель навигации"
        >
            <div className={styles.topSection}>
                {header}
                {nav}
            </div>

            {footerSlot && <div className={styles.bottomSection}>{footerSlot}</div>}
        </aside>
    );
}

export default SidebarLayout;
