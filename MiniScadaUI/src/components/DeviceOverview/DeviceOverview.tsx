import { memo, useState } from 'react';
import { useDevicesSummary } from '../../hooks/useDevicesSummary';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../../utils/deviceAdapter';
import DeviceConfigPanel from '../DeviceConfigPanel/DeviceConfigPanel';
import DeviceModal from '../DeviceModal/DeviceModal';
import DeviceTable from '../DeviceTable/DeviceTable';
import styles from './DeviceOverview.module.css';

export interface IDeviceOverviewProps {
    /** Список конфигураций устройств */
    readonly devices?: readonly IDeviceConfigCompat[];
    /** Опциональный обработчик переключения дискретного выхода (DO) */
    readonly onChannelToggle?: (channelId: string, nextValue: boolean) => void;
    /** Обработчик импорта (открытия) новых JSON-конфигураций устройств */
    readonly onImportConfigs?: (
        configs: readonly IDeviceConfigCompat[],
        replace: boolean,
    ) => Promise<void> | void;
    /** Обработчик включения/выключения выбранных конфигураций устройств */
    readonly onSetDevicesEnabled?: (
        deviceIds: readonly string[],
        enabled: boolean,
    ) => Promise<void> | void;
    /** Обработчик сохранения отредактированной конфигурации устройства через REST API */
    readonly onUpdateDeviceConfig?: (
        deviceId: string,
        updatedDevice: IDeviceConfigCompat,
    ) => Promise<void> | void;
}

/**
 * Вкладка «Устройства» (DeviceOverview).
 * Отображает панель работы с конфигурациями (импорт/открытие, выключение выбранных конфигов),
 * сводную статистику, таблицу источников Modbus и модальное окно `DeviceModal` с `DeviceCard`
 * при выборе пунктов «Подробнее» или «Редактировать».
 */
function DeviceOverview({
    devices = [],
    onChannelToggle,
    onImportConfigs,
    onSetDevicesEnabled,
    onUpdateDeviceConfig,
}: IDeviceOverviewProps) {
    const [hideDisabledCards, setHideDisabledCards] = useState(false);
    const [modalState, setModalState] = useState<{
        readonly deviceId: string;
        readonly mode: 'details' | 'edit';
    } | null>(null);

    const safeDevices: readonly IDeviceConfigCompat[] = Array.isArray(devices) ? devices : [];

    const { totalDevices, enabledDevicesCount, onlineDevicesCount, totalChannels } =
        useDevicesSummary(safeDevices);

    const visibleDevices = hideDisabledCards
        ? safeDevices.filter((dev) => isDeviceConfigEnabled(dev))
        : safeDevices;

    const activeModalDevice = modalState
        ? (safeDevices.find((dev) => dev?.device_id === modalState.deviceId) ?? null)
        : null;

    const handleToggleSingleDeviceEnabled = onSetDevicesEnabled
        ? (deviceId: string, enabled: boolean) => {
              void onSetDevicesEnabled([deviceId], enabled);
          }
        : undefined;

    const handleOpenDetails = (deviceId: string) => {
        setModalState({ deviceId, mode: 'details' });
    };

    const handleOpenEdit = (deviceId: string) => {
        setModalState({ deviceId, mode: 'edit' });
    };

    const handleCloseModal = () => {
        setModalState(null);
    };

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

            {/* Панель управления конфигурациями устройств (импорт/открытие, выбор и отключение) */}
            <DeviceConfigPanel
                devices={safeDevices}
                hideDisabledCards={hideDisabledCards}
                onToggleHideDisabledCards={setHideDisabledCards}
                onImportConfigs={onImportConfigs}
                onSetDevicesEnabled={onSetDevicesEnabled}
            />

            {/* Таблица источников Modbus */}
            {visibleDevices.length > 0 ? (
                <DeviceTable
                    devices={visibleDevices}
                    onOpenDetails={handleOpenDetails}
                    onOpenEdit={handleOpenEdit}
                    onToggleDeviceEnabled={handleToggleSingleDeviceEnabled}
                />
            ) : (
                <div className={styles.emptyState}>
                    <div className={styles.emptyTitle}>
                        {safeDevices.length > 0 && hideDisabledCards
                            ? 'Все конфигурации устройств сейчас выключены'
                            : 'Нет подключенных устройств'}
                    </div>
                    <div className={styles.emptyText}>
                        {safeDevices.length > 0 && hideDisabledCards
                            ? 'Включите нужные конфигурации в панели выше или снимите галочку «Скрывать выключенные карточки».'
                            : 'Импортируйте JSON-конфигурацию устройства с помощью кнопки «Импорт / Открыть JSON…» выше.'}
                    </div>
                </div>
            )}

            {/* Большая модалка с DeviceCard (открывается по кнопкам «Подробнее» и «Редактировать») */}
            <DeviceModal
                device={activeModalDevice}
                initialMode={modalState?.mode ?? 'details'}
                onClose={handleCloseModal}
                onChannelToggle={onChannelToggle}
                onToggleDeviceEnabled={handleToggleSingleDeviceEnabled}
                onSaveDeviceConfig={onUpdateDeviceConfig}
            />
        </div>
    );
}

export default memo(DeviceOverview);
