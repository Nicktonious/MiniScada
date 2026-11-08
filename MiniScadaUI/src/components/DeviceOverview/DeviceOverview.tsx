import { memo, useCallback, useState } from 'react';
import { useDevicesSummary } from '../../hooks/useDevicesSummary';
import { useDevices } from '../../store/useDeviceConfigStore';
import { isDeviceConfigEnabled } from '../../utils/deviceAdapter';
import DeviceConfigPanel from '../DeviceConfigPanel/DeviceConfigPanel';
import DeviceModal, { type DeviceModalMode } from '../DeviceModal/DeviceModal';
import DeviceTable from '../DeviceTable/DeviceTable';
import { OverviewPageLayout } from '../layout';
import { EmptyState, PageHeader } from '../ui';

interface IDeviceModalState {
    readonly deviceId: string;
    readonly mode: DeviceModalMode;
}

export interface DeviceOverviewProps {
    readonly className?: string;
}

/**
 * Вкладка «Устройства» (DeviceOverview).
 */
export function DeviceOverview({ className }: DeviceOverviewProps = {}) {
    const devices = useDevices();
    const [hideDisabled, setHideDisabled] = useState(false);
    const [activeModal, setActiveModal] = useState<IDeviceModalState | null>(null);

    const { totalDevices, enabledDevicesCount, onlineDevicesCount, totalChannels } =
        useDevicesSummary(devices);

    const visibleDevices = hideDisabled
        ? devices.filter((dev) => isDeviceConfigEnabled(dev))
        : devices;

    const handleOpenDetails = useCallback((deviceId: string) => {
        setActiveModal({ deviceId, mode: 'details' });
    }, []);

    const handleOpenEdit = useCallback((deviceId: string) => {
        setActiveModal({ deviceId, mode: 'edit' });
    }, []);

    const handleCloseModal = useCallback(() => {
        setActiveModal(null);
    }, []);

    const handleToggleModalMode = useCallback((editing: boolean) => {
        setActiveModal((prev) => (prev ? { ...prev, mode: editing ? 'edit' : 'details' } : null));
    }, []);

    return (
        <OverviewPageLayout
            className={className}
            header={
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
            }
            toolbar={
                <DeviceConfigPanel
                    hideDisabled={hideDisabled}
                    onHideDisabledChange={setHideDisabled}
                />
            }
            modals={
                <DeviceModal
                    deviceId={activeModal?.deviceId ?? null}
                    mode={activeModal?.mode ?? 'details'}
                    onClose={handleCloseModal}
                    onToggleMode={handleToggleModalMode}
                />
            }
        >
            {visibleDevices.length > 0 ? (
                <DeviceTable
                    devices={visibleDevices}
                    onOpenDetails={handleOpenDetails}
                    onOpenEdit={handleOpenEdit}
                />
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
        </OverviewPageLayout>
    );
}

export default memo(DeviceOverview);
