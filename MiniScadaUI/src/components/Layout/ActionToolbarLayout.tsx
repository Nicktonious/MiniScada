import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './ActionToolbarLayout.module.css';

export interface ActionToolbarLayoutProps {
    /** Левая группа элементов (счетчики, чекбоксы выбора) */
    readonly leftSlot?: ReactNode;
    /** Правая группа элементов (кнопки добавления, импорта, экспорта) */
    readonly rightSlot?: ReactNode;
    /** Опциональный баннер под панелью (например, предупреждение или ошибка) */
    readonly banner?: ReactNode;
    readonly className?: string;
}

/**
 * Презентационный макет панели действий конфигурации (ActionToolbarLayout).
 */
export function ActionToolbarLayout({
    leftSlot,
    rightSlot,
    banner,
    className,
}: ActionToolbarLayoutProps) {
    return (
        <section className={cn(styles.panel, className)}>
            <div className={styles.toolbar}>
                {leftSlot && <div className={styles.toolbarLeft}>{leftSlot}</div>}
                {rightSlot && <div className={styles.toolbarRight}>{rightSlot}</div>}
            </div>
            {banner}
        </section>
    );
}

export default ActionToolbarLayout;
