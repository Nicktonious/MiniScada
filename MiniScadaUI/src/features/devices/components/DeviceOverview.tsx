import { memo, useCallback, useMemo, useState } from 'react';
import { FILTER_ALL } from '../../../constants/filters';
import { useDevicesSummary } from '../hooks/useDevicesSummary';
import { useJsonImportToolbar } from '../../../hooks/useJsonImportToolbar';
import { useDeviceConfigStore, useDevices } from '../../../store/useDeviceConfigStore';
import type { IDeviceConfig } from '../../../types';
import {
    extractConnectionInfo,
    isDeviceConfigEnabled,
    parseUploadedDeviceConfigs,
} from '../utils/deviceAdapter';
import DeviceModal, { type DeviceModalMode } from './DeviceModal';
import DeviceTable from './DeviceTable';
import { OverviewPageLayout } from '../../../components/layout';
import { AlertBanner, Checkbox, EmptyState, FilterBar, JsonFileUploadButton, PageHeader } from '../../../components/ui';

interface IDeviceModalState {
    readonly deviceId: string;
    readonly mode: DeviceModalMode;
}

export interface DeviceOverviewProps {
    readonly className?: string;
}

type DeviceStatusFilter = typeof FILTER_ALL | 'ACTIVE' | 'DISABLED';

/**
 * Вкладка «Устройства» (DeviceOverview).
 */
export function DeviceOverview({ className }: DeviceOverviewProps = {}) {
    const devices = useDevices();
    const importConfigs = useDeviceConfigStore((state) => state.importConfigs);
    const [activeModal, setActiveModal] = useState<IDeviceModalState | null>(null);

    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<DeviceStatusFilter>(FILTER_ALL);

    const { totalDevices, enabledDevicesCount, onlineDevicesCount, totalChannels } =
        useDevicesSummary(devices);

    const {
        replaceModeId,
        replaceOnImport,
        setReplaceOnImport,
        isImporting,
        feedback,
        clearFeedback,
        handleFilesSelected,
    } = useJsonImportToolbar<IDeviceConfig>({
        parseFn: parseUploadedDeviceConfigs,
        onSave: async (items, replace) => {
            await importConfigs(items, replace);
        },
        entityName: 'конфигураций устройств',
    });

    const hasActiveFilters = searchQuery.trim().length > 0 || statusFilter !== FILTER_ALL;

    const handleResetFilters = useCallback(() => {
        setSearchQuery('');
        setStatusFilter(FILTER_ALL);
    }, []);

    const visibleDevices = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        return devices.filter((dev) => {
            const isEnabled = isDeviceConfigEnabled(dev);
            if (statusFilter === 'ACTIVE' && !isEnabled) return false;
            if (statusFilter === 'DISABLED' && isEnabled) return false;

            if (!query) return true;

            const nameMatch = (dev.name ?? '').toLowerCase().includes(query);
            const idMatch = (dev.device_id ?? '').toLowerCase().includes(query);
            const conn = extractConnectionInfo(dev);
            const endpointMatch = conn.endpoint.toLowerCase().includes(query);
            const slaveMatch = String(conn.slaveId).includes(query);

            return nameMatch || idMatch || endpointMatch || slaveMatch;
        });
    }, [devices, searchQuery, statusFilter]);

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

    const headerActions = (
        <>
            <JsonFileUploadButton
                variant="primary"
                disabled={isImporting}
                onBeforeOpen={clearFeedback}
                onFilesSelected={handleFilesSelected}
            >
                Импорт JSON…
            </JsonFileUploadButton>

            <Checkbox
                id={replaceModeId}
                label="Заменять при импорте"
                checked={replaceOnImport}
                onChange={(e) => setReplaceOnImport(e.target.checked)}
                disabled={isImporting}
            />
        </>
    );

    const banner = feedback ? (
        <AlertBanner
            variant={feedback.type}
            onDismiss={clearFeedback}
        >
            {feedback.message}
        </AlertBanner>
    ) : null;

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
                    actions={headerActions}
                />
            }
            banner={banner}
            filterBar={
                <FilterBar
                    search={{
                        value: searchQuery,
                        onChange: setSearchQuery,
                        placeholder: 'Поиск по имени, ID, хосту или Unit ID…',
                        label: 'Поиск по устройствам',
                    }}
                    filters={[
                        {
                            id: 'status',
                            label: 'Статус',
                            value: statusFilter,
                            onChange: (val) => setStatusFilter(val as DeviceStatusFilter),
                            options: [
                                { value: FILTER_ALL, label: 'Все устройства' },
                                { value: 'ACTIVE', label: 'Только активные' },
                                { value: 'DISABLED', label: 'Только выключенные' },
                            ],
                        },
                    ]}
                    hasActiveFilters={hasActiveFilters}
                    onReset={handleResetFilters}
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
                        devices.length > 0 && hasActiveFilters
                            ? 'Нет устройств, соответствующих заданным фильтрам'
                            : 'Нет подключенных устройств'
                    }
                    description={
                        devices.length > 0 && hasActiveFilters
                            ? 'Попробуйте изменить параметры поиска или сбросить фильтры.'
                            : 'Загрузите JSON-конфигурацию с помощью кнопки «Импорт JSON…» выше.'
                    }
                />
            )}
        </OverviewPageLayout>
    );
}

export default memo(DeviceOverview);
