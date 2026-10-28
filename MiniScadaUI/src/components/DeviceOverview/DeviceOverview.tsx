import { memo } from 'react';
import { useDevicesSummary } from '../../hooks/useDevicesSummary';
import { useDevices } from '../../store/useDeviceConfigStore';
import { isDeviceConfigEnabled } from '../../utils/deviceAdapter';
import DeviceConfigPanel from '../DeviceConfigPanel/DeviceConfigPanel';
import DeviceModal from '../DeviceModal/DeviceModal';
import DeviceTable from '../DeviceTable/DeviceTable';
import { DevicesViewProvider, useDevicesView } from './DevicesViewContext';
import styles from './DeviceOverview.module.css';

function DeviceOverviewContent() {
    const devices = useDevices();
    const { hideDisabled } = useDevicesView();

    const { totalDevices, enabledDevicesCount, onlineDevicesCount, totalChannels } =
        useDevicesSummary(devices);

    const visibleDevices = hideDisabled
        ? devices.filter((dev) => isDeviceConfigEnabled(dev))
        : devices;

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div className={styles.titleArea}>
                    <h2 className={styles.title}>Устройства</h2>
                    <p className={styles.subtitle}>
                        Сводная таблица источников Modbus и управление конфигурациями
                    </p>
                </div>

                <div className={styles.statsBar}>
                    <div className={styles.statBadge}>
                        <span>Активно конфигов:</span>
                        <span className={styles.statValue}>
                            {enabledDevicesCount}/{totalDevices}
                        </span>
                    </div>
                    <div className={styles.statBadge}>
                        <span>В сети:</span>
                        <span className={styles.statValue}>
                            {onlineDevicesCount}/{enabledDevicesCount} онлайн
                        </span>
                    </div>
                    <div className={styles.statBadge}>
                        <span>Каналов:</span>
                        <span className={styles.statValue}>{totalChannels}</span>
                    </div>
                </div>
            </header>

            <DeviceConfigPanel />

            {visibleDevices.length > 0 ? (
                <DeviceTable devices={visibleDevices} />
            ) : (
                <div className={styles.emptyState}>
                    <div className={styles.emptyTitle}>
                        {devices.length > 0 && hideDisabled
                            ? 'Все конфигурации устройств сейчас выключены'
                            : 'Нет подключенных устройств'}
                    </div>
                    <div className={styles.emptyText}>
                        {devices.length > 0 && hideDisabled
                            ? 'Включите нужные конфигурации в панели выше или снимите галочку «Скрывать выключенные устройства».'
                            : 'Импортируйте JSON-конфигурацию устройства с помощью кнопки «Импорт / Открыть JSON…» выше.'}
                    </div>
                </div>
            )}

            <DeviceModal />
        </div>
    );
}

/**
 * Вкладка «Устройства» (DeviceOverview).
 * Оборачивает представление в `DevicesViewProvider` и берет конфигурации из `useDeviceConfigStore`
 * без каскадного проброса пропсов.
 */
function DeviceOverview() {
    return (
        <DevicesViewProvider>
            <DeviceOverviewContent />
        </DevicesViewProvider>
    );
}

export default memo(DeviceOverview);
