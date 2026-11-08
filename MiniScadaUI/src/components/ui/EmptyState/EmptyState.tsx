import { memo, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './EmptyState.module.css';

export interface IEmptyStateProps {
    readonly title?: ReactNode;
    readonly description?: ReactNode;
    readonly compact?: boolean;
    readonly className?: string;
    readonly children?: ReactNode;
}

/**
 * Переиспользуемый блок пустого состояния страницы, таблицы или вложенной секции (`compact`).
 */
export function EmptyState({
    title,
    description,
    compact = false,
    className,
    children,
}: IEmptyStateProps) {
    if (compact) {
        return (
            <div className={cn(styles.emptyCompact, className)}>
                {title ?? description ?? children}
            </div>
        );
    }

    return (
        <div className={cn(styles.emptyState, className)}>
            {title && <div className={styles.emptyTitle}>{title}</div>}
            {description && <div className={styles.emptyText}>{description}</div>}
            {children}
        </div>
    );
}

export default memo(EmptyState);
