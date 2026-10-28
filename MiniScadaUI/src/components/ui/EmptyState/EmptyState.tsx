import { memo, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './EmptyState.module.css';

export interface IEmptyStateProps {
    readonly title?: ReactNode;
    readonly description?: ReactNode;
    readonly compact?: boolean;
    readonly className?: string;
}

/**
 * Переиспользуемый блок пустого состояния страницы, таблицы или вложенной секции (`compact`).
 */
export function EmptyState({
    title,
    description,
    compact = false,
    className,
}: IEmptyStateProps) {
    if (compact) {
        return <div className={cn(styles.emptyCompact, className)}>{title ?? description}</div>;
    }

    return (
        <div className={cn(styles.emptyState, className)}>
            {title && <div className={styles.emptyTitle}>{title}</div>}
            {description && <div className={styles.emptyText}>{description}</div>}
        </div>
    );
}

export default memo(EmptyState);
