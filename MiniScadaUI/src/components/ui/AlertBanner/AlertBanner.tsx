import { memo, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './AlertBanner.module.css';

export type AlertBannerVariant = 'success' | 'error';

export interface IAlertBannerProps {
    readonly variant: AlertBannerVariant;
    readonly children: ReactNode;
    readonly onDismiss?: () => void;
    readonly className?: string;
}

/**
 * Баннер уведомления об успехе или ошибке с опциональной кнопкой закрытия `✕`.
 */
export function AlertBanner({
    variant,
    children,
    onDismiss,
    className,
}: IAlertBannerProps) {
    return (
        <div
            className={cn(
                styles.banner,
                variant === 'error' ? styles.variantError : styles.variantSuccess,
                className,
            )}
            role={variant === 'error' ? 'alert' : 'status'}
        >
            <span>{children}</span>
            {onDismiss && (
                <button
                    type="button"
                    className={styles.dismissBtn}
                    onClick={onDismiss}
                    aria-label="Закрыть уведомление"
                >
                    ✕
                </button>
            )}
        </div>
    );
}

export default memo(AlertBanner);
