import { memo } from 'react';
import { useIsConnected } from '../../store/useTelemetryStore';
import styles from './NavBar.module.css';

/**
 * Индикатор состояния сетевого подключения к серверу телеметрии (SSE).
 * Изолирует подписку на `useIsConnected` из глобального стора от основного компонента `NavBar`.
 */
function ConnectionStatusBadge() {
    const isConnected = useIsConnected();

    const statusText = isConnected ? 'Система активна' : 'Связь с сервером потеряна';

    const tooltip = isConnected
        ? 'Соединение с SSE сервером активно'
        : 'Нет подключения к серверу телеметрии';

    return (
        <div
            className={styles.statusIndicator}
            title={tooltip}
        >
            <span
                className={isConnected ? styles.onlineDot : styles.offlineDot}
                aria-hidden="true"
            />
            <span>{statusText}</span>
        </div>
    );
}

export default memo(ConnectionStatusBadge);
