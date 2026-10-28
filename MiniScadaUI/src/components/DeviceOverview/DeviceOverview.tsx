import { memo } from 'react';
import { useDevicesSummary } from '../../hooks/useDevicesSummary';
import { useDevices } from '../../store/useDeviceConfigStore';
import { isDeviceConfigEnabled } from '../../utils/deviceAdapter';
import DeviceConfigPanel from '../DeviceConfigPanel/DeviceConfigPanel';
import DeviceModal from '../DeviceModal/DeviceModal';
import DeviceTable from '../DeviceTable/DeviceTable';
import { EmptyState, PageHeader } from '../ui';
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
            <PageHeader
                title="Устройства"
                subtitle="Сводная таблица источников Modbus и управление конфигурациями"
                stats={[
                    {
                        label: 'Активно конфигов',
                        value: `${enabledDevicesCount}/${totalDevices}`,
                    },
                    {
                        label: 'В сети',
                        value: `${onlineDevicesCount}/${enabledDevicesCount} онлайн`,
                    },
                    {
                        label: 'Каналов',
                        value: totalChannels,
                    },
                ]}
            />

            <DeviceConfigPanel />

            {visibleDevices.length > 0 ? (
                <DeviceTable devices={visibleDevices} />
            ) : (
                <EmptyState
                    title={
                        devices.length > 0 && hideDisabled
                            ? 'Все конфигурации устройств сейчас выключены'
                            : 'Нет подключенных устройств'
                    }
                    description={
                        devices.length > 0 && hideDisabled
                            ? 'Включите нужные конфигурации в панели выше или снимите галочку «Скрывать выключенные устройства».'
                            : 'Импортируйте JSON-конфигурацию устройства с помощью кнопки «Импорт / Открыть JSON…» выше.'
                    }
                />
            )}

            <DeviceModal />
        </div>
    );
}

/**
 * Вкладка «Устройства» (DeviceOverview).
 */
function DeviceOverview() {
    return (
        <DevicesViewProvider>
            <DeviceOverviewContent />
        </DevicesViewProvider>
    );
}

export default memo(DeviceOverview);
