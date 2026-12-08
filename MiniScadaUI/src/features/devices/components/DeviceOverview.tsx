import { memo, useCallback, useMemo, useState } from 'react';
import { useDeviceById, useDeviceConfigStore, useDevices } from '../../../store/useDeviceConfigStore';
import { isDeviceOnlineState, useIsConnected, useTelemetryStore } from '../../../store/useTelemetryStore';
import type { IDeviceConfig } from '../../../types';
import {
    isDeviceConfigEnabled,
    parseUploadedDeviceConfigs,
} from '../utils/deviceAdapter';
import { createDeviceFilterEngine } from '../utils/deviceFilterEngine';
import { useFilterEngine } from '../../../utils/filtering';
import DeviceCard from './DeviceCard';
import DeviceTable from './DeviceTable';
import { OverviewPageLayout } from '../../../components/layout';
import {
    Button,
    EmptyState,
    FilterToolbar,
    JsonImportControl,
    ModalDialog,
    PageHeader,
    SummaryHUD,
    type ISummaryMetric,
} from '../../../components/ui';
import { downloadJsonFile } from '../../../utils/fileDownloader';

export type DeviceModalMode = 'details' | 'edit';

interface IDeviceModalState {
    readonly deviceId: string;
    readonly mode: DeviceModalMode;
}

export interface DeviceOverviewProps {
    readonly className?: string;
}

interface IDevicesSummary {
    readonly totalDevices: number;
    readonly enabledDevicesCount: number;
    readonly onlineDevicesCount: number;
    readonly totalChannels: number;
}

/**
 * Вычисляет агрегированную статистику по списку устройств (чистая функция).
 */
export function calculateDevicesSummary(
    devices: readonly IDeviceConfig[],
    isConnected: boolean,
    devicesRuntime: Readonly<Record<string, { readonly is_online?: boolean } | undefined>>,
): IDevicesSummary {
    let enabledDevicesCount = 0;
    let onlineDevicesCount = 0;
    let totalChannels = 0;

    for (const dev of devices) {
        const isEnabled = isDeviceConfigEnabled(dev);
        if (isEnabled) {
            enabledDevicesCount += 1;
        }

        const runtimeState = devicesRuntime[dev.device_id];
        if (isEnabled && isDeviceOnlineState(isConnected, runtimeState)) {
            onlineDevicesCount += 1;
        }

        totalChannels += dev.channels.length;
    }

    return {
        totalDevices: devices.length,
        enabledDevicesCount,
        onlineDevicesCount,
        totalChannels,
    };
}

/**
 * Хук получения сводной статистики по сконфигурированным устройствам и их каналам.
 */
export function useDevicesSummary(devices: readonly IDeviceConfig[]): IDevicesSummary {
    const isConnected = useIsConnected();
    const devicesRuntime = useTelemetryStore((state) => state.devices);

    return calculateDevicesSummary(devices, isConnected, devicesRuntime);
}

/**
 * Вкладка «Устройства» (DeviceOverview).
 */
export function DeviceOverview({ className }: DeviceOverviewProps = {}) {
    const devices = useDevices();
    const importConfigs = useDeviceConfigStore((state) => state.importConfigs);
    const [activeModal, setActiveModal] = useState<IDeviceModalState | null>(null);

    const activeDevice = useDeviceById(activeModal?.deviceId ?? null);

    // ООП-движок фильтрации
    const filterEngine = useMemo(() => createDeviceFilterEngine(), []);
    const {
        filteredItems: visibleDevices,
        searchQuery,
        setSearchQuery,
        filterValues,
        setFilterValue,
        resetFilters,
        descriptors,
        activeFiltersCount,
        hasActiveFilters,
    } = useFilterEngine({
        engine: filterEngine,
        items: devices,
    });

    const { totalDevices, enabledDevicesCount, onlineDevicesCount, totalChannels } =
        useDevicesSummary(devices);

    const summaryMetrics: readonly ISummaryMetric[] = useMemo(
        () => [
            {
                label: 'Всего источников',
                value: totalDevices,
                tone: 'neutral',
            },
            {
                label: 'Активно конфигов',
                value: `${enabledDevicesCount}/${totalDevices}`,
                tone: 'accent',
            },
            {
                label: 'В сети (Онлайн)',
                value: onlineDevicesCount,
                subValue: `из ${enabledDevicesCount} активных`,
                tone: onlineDevicesCount > 0 ? 'online' : 'neutral',
            },
            {
                label: 'Каналов ввода-вывода',
                value: totalChannels,
                tone: 'neutral',
            },
        ],
        [totalDevices, enabledDevicesCount, onlineDevicesCount, totalChannels],
    );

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

    const handleExportDevices = useCallback(() => {
        downloadJsonFile(devices, 'devices_config.json');
    }, [devices]);

    const headerActions = (
        <div className="flex flex-wrap items-center gap-2">
            <Button
                variant="secondary"
                size="md"
                onClick={handleExportDevices}
                disabled={devices.length === 0}
                title="Скачать текущие конфигурации всех устройств в JSON-файл"
            >
                Скачать JSON
            </Button>

            <JsonImportControl
                entityName="конфигураций устройств"
                parseFn={parseUploadedDeviceConfigs}
                onImport={importConfigs}
            />
        </div>
    );

    return (
        <OverviewPageLayout
            className={className}
            header={
                <PageHeader
                    title="Устройства"
                    subtitle="Сводная таблица источников Modbus и управление конфигурациями"
                    actions={headerActions}
                />
            }
            summary={<SummaryHUD metrics={summaryMetrics} />}
            filterBar={
                <FilterToolbar
                    search={{
                        value: searchQuery,
                        onChange: setSearchQuery,
                        placeholder: 'Поиск по имени, ID, хосту или Unit ID…',
                        label: 'Поиск по устройствам',
                    }}
                    descriptors={descriptors}
                    filterValues={filterValues}
                    onFilterChange={setFilterValue}
                    activeFiltersCount={activeFiltersCount}
                    onReset={resetFilters}
                />
            }
            modals={
                <ModalDialog
                    isOpen={Boolean(activeDevice)}
                    title={
                        activeModal?.mode === 'edit'
                            ? 'Редактирование каналов источника Modbus'
                            : 'Карточка источника Modbus'
                    }
                    onClose={handleCloseModal}
                >
                    {activeDevice && (
                        <DeviceCard
                            device={activeDevice}
                            isEditing={activeModal?.mode === 'edit'}
                            onToggleEditing={handleToggleModalMode}
                        />
                    )}
                </ModalDialog>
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
