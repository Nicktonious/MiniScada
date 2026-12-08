import { memo } from 'react';
import { cn } from '../../../utils/cn';
import styles from './StatusBadge.module.css';

export type StatusBadgeVariant = 'online' | 'offline' | 'warning' | 'disabled';

export interface IStatusBadgeProps {
    readonly variant: StatusBadgeVariant;
    readonly label?: string;
    readonly tooltip?: string;
    readonly showDot?: boolean;
}

const VARIANT_MAP: Record<StatusBadgeVariant, string> = {
    online: styles.statusOnline,
    offline: styles.statusOffline,
    warning: styles.statusWarning,
    disabled: styles.statusDisabled,
};

/**
 * Универсальный бейдж статуса с индикаторной точкой (`Online`, `Offline`, `Предупреждение`, `Отключен` и т.д.).
 */
export function StatusBadge({ variant, label, tooltip, showDot = true }: IStatusBadgeProps) {
    return (
        <span
            className={cn(styles.statusBadge, VARIANT_MAP[variant])}
            title={tooltip}
            aria-label={label || tooltip}
        >
            {showDot && (
                <span
                    className={styles.statusDot}
                    aria-hidden="true"
                />
            )}
            {label && <span>{label}</span>}
        </span>
    );
}

export default memo(StatusBadge);
