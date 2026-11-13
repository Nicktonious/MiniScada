import { memo } from 'react';
import { useIsConnected } from '../../../store/useTelemetryStore';
import styles from './NavBar.module.css';

export interface IConnectionStatusBadgeProps {
    /** Скрыть текстовую подпись, оставив только индикатор (для свернутого сайдбара) */
    readonly compact?: boolean;
}

/**
 * Индикатор состояния сетевого подключения к серверу телеметрии (SSE).
 * Изолирует подписку на `useIsConnected` из глобального стора.
 */
export function ConnectionStatusBadge({ compact = false }: IConnectionStatusBadgeProps) {
    const isConnected = useIsConnected();

    const statusText = isConnected ? 'Система активна' : 'Связь с сервером потеряна';

    const tooltip = isConnected
        ? 'Соединение с SSE сервером активно'
        : 'Нет подключения к серверу телеметрии';

    return (
        <div
            className={styles.statusIndicator}
            title={tooltip}
            aria-label={statusText}
        >
            <span
                className={isConnected ? styles.onlineDot : styles.offlineDot}
                aria-hidden="true"
            />
            {!compact && <span>{statusText}</span>}
        </div>
    );
}

export default memo(ConnectionStatusBadge);
