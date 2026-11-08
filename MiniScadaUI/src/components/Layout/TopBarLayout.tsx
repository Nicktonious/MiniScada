import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './TopBarLayout.module.css';

export interface TopBarLayoutProps {
    /** Левый слот верхней панели (например, селектор рабочего пространства) */
    readonly leftSlot?: ReactNode;
    /** Правый слот верхней панели (например, переключатель темы, профиль) */
    readonly rightSlot?: ReactNode;
    readonly className?: string;
}

/**
 * Презентационный макет верхней панели навигации и действий (TopBarLayout).
 */
export function TopBarLayout({ leftSlot, rightSlot, className }: TopBarLayoutProps) {
    return (
        <header className={cn(styles.header, className)}>
            <div className={styles.inner}>
                <div className={styles.leftActions}>{leftSlot}</div>
                <div className={styles.rightActions}>{rightSlot}</div>
            </div>
        </header>
    );
}

export default TopBarLayout;
