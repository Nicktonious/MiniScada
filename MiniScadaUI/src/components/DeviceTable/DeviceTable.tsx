import { memo, useEffect, useRef, useState } from 'react';
import { useDeviceState, useIsConnected, useIsDeviceOnline } from '../../store/useTelemetryStore';
import { cn } from '../../utils/cn';
import {
    extractConnectionInfo,
    isDeviceConfigEnabled,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import styles from './DeviceTable.module.css';

export interface IDeviceTableProps {
    /** Список конфигураций устройств для отображения в таблице */
    readonly devices: readonly IDeviceConfigCompat[];
    /** Открыть модальное окно карточки устройства в режиме просмотра («Подробнее») */
    readonly onOpenDetails: (deviceId: string) => void;
    /** Открыть модальное окно карточки устройства в режиме редактирования («Редактировать») */
    readonly onOpenEdit: (deviceId: string) => void;
    /** Включить или выключить опрос конкретного устройства */
    readonly onToggleDeviceEnabled?: (deviceId: string, enabled: boolean) => void;
}

interface IDeviceTableRowProps {
    readonly device: IDeviceConfigCompat;
    readonly isMenuOpen: boolean;
    readonly onToggleMenu: (deviceId: string) => void;
    readonly onCloseMenu: () => void;
    readonly onOpenDetails: (deviceId: string) => void;
    readonly onOpenEdit: (deviceId: string) => void;
    readonly onToggleDeviceEnabled?: (deviceId: string, enabled: boolean) => void;
}

/**
 * Строка таблицы устройства с изолированной подпиской на онлайн-статус из стора.
 */
const DeviceTableRow = memo(function DeviceTableRow({
    device,
    isMenuOpen,
    onToggleMenu,
    onCloseMenu,
    onOpenDetails,
    onOpenEdit,
    onToggleDeviceEnabled,
}: IDeviceTableRowProps) {
    const deviceId = device.device_id;
    const isConnected = useIsConnected();
    const isDeviceOnline = useIsDeviceOnline(deviceId);
    const deviceRuntime = useDeviceState(deviceId);

    const isConfigEnabled = isDeviceConfigEnabled(device);
    const isOnline = isConfigEnabled && isDeviceOnline;
    const connectionInfo = extractConnectionInfo(device, deviceRuntime?.endpoint);

    const channels = Array.isArray(device.channels) ? device.channels : [];
    const totalChannels = channels.length;
    const diCount = channels.filter((c) => c?.type === 'DI').length;
    const doCount = channels.filter((c) => c?.type === 'DO').length;
    const aiCount = channels.filter((c) => c?.type === 'AI').length;
    const hiddenCount = channels.filter((c) => c?.hidden).length;

    const statusBadgeClass = !isConfigEnabled
        ? styles.statusDisabled
        : isOnline
          ? styles.statusOnline
          : styles.statusOffline;

    const statusLabel = !isConfigEnabled ? 'Disabled' : isOnline ? 'Online' : 'Offline';

    const statusTooltip = !isConfigEnabled
        ? 'Опрос устройства отключен в конфигурации'
        : !isConnected
          ? 'Связь с сервером SCADA потеряна'
          : isOnline
            ? 'Устройство отвечает на запросы'
            : 'Связь с устройством потеряна (таймаут Modbus)';

    const handleDetailsClick = () => {
        onCloseMenu();
        onOpenDetails(deviceId);
    };

    const handleEditClick = () => {
        onCloseMenu();
        onOpenEdit(deviceId);
    };

    const handleToggleEnabledClick = () => {
        onCloseMenu();
        if (onToggleDeviceEnabled) {
            onToggleDeviceEnabled(deviceId, !isConfigEnabled);
        }
    };

    return (
        <tr className={cn(styles.row, !isConfigEnabled && styles.rowDisabled)}>
            {/* 1. Имя / Alias */}
            <td className={styles.cellName}>
                <button
                    type="button"
                    className={styles.nameLinkBtn}
                    onClick={handleDetailsClick}
                    title="Открыть подробную карточку устройства"
                >
                    {device.name || 'Без названия'}
                </button>
                {device.description && (
                    <span className={styles.deviceDesc}>{device.description}</span>
                )}
            </td>

            {/* 2. Протокол + Endpoint */}
            <td className={styles.cellEndpoint}>
                <span className={styles.protocolTag}>{connectionInfo.protocol}</span>
                <span className={styles.endpointValue}>{connectionInfo.endpoint}</span>
                <span className={styles.slaveMeta}>Slave #{connectionInfo.slaveId}</span>
            </td>

            {/* 3. ID устройства */}
            <td className={styles.cellId}>
                <code className={styles.idCode}>{deviceId}</code>
            </td>

            {/* 4. Число каналов */}
            <td className={styles.cellChannels}>
                <span className={styles.channelTotal}>{totalChannels}</span>
                {totalChannels > 0 && (
                    <span className={styles.channelBreakdown}>
                        DI:{diCount} • DO:{doCount} • AI:{aiCount}
                        {hiddenCount > 0 ? ` (скр: ${hiddenCount})` : ''}
                    </span>
                )}
            </td>

            {/* 5. Статус Online / Offline / Disabled */}
            <td className={styles.cellStatus}>
                <span
                    className={cn(styles.statusBadge, statusBadgeClass)}
                    title={statusTooltip}
                >
                    <span
                        className={styles.statusDot}
                        aria-hidden="true"
                    />
                    <span>{statusLabel}</span>
                </span>
            </td>

            {/* 6. Вертикальное троеточие с контекстным меню */}
            <td className={styles.cellActions}>
                <div className={styles.menuContainer}>
                    <button
                        type="button"
                        className={cn(styles.kebabBtn, isMenuOpen && styles.kebabBtnActive)}
                        aria-label={`Действия для устройства ${device.name || deviceId}`}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggleMenu(deviceId);
                        }}
                    >
                        ⋮
                    </button>

                    {isMenuOpen && (
                        <div
                            className={styles.dropdownMenu}
                            role="menu"
                            aria-label="Действия с устройством"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                type="button"
                                role="menuitem"
                                className={styles.menuItem}
                                onClick={handleDetailsClick}
                            >
                                Подробнее
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className={styles.menuItem}
                                onClick={handleEditClick}
                            >
                                Редактировать
                            </button>
                            {typeof onToggleDeviceEnabled === 'function' && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    className={cn(
                                        styles.menuItem,
                                        isConfigEnabled
                                            ? styles.menuItemDanger
                                            : styles.menuItemSuccess,
                                    )}
                                    onClick={handleToggleEnabledClick}
                                >
                                    {isConfigEnabled ? 'Выключить' : 'Включить'}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </td>
        </tr>
    );
});

/**
 * Таблица сконфигурированных Modbus-источников на вкладке «Устройства».
 * Колонки: | Имя / Alias | Протокол + Эндпоинт | ID | Число каналов | Online / Offline | ⋮ |
 */
function DeviceTable({
    devices,
    onOpenDetails,
    onOpenEdit,
    onToggleDeviceEnabled,
}: IDeviceTableProps) {
    const [openMenuDeviceId, setOpenMenuDeviceId] = useState<string | null>(null);
    const tableWrapperRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!openMenuDeviceId) return;

        const handleOutsideClick = (event: MouseEvent) => {
            if (
                tableWrapperRef.current &&
                !tableWrapperRef.current.contains(event.target as Node)
            ) {
                setOpenMenuDeviceId(null);
            } else {
                setOpenMenuDeviceId(null);
            }
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpenMenuDeviceId(null);
            }
        };

        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('click', handleOutsideClick);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [openMenuDeviceId]);

    const handleToggleMenu = (deviceId: string) => {
        setOpenMenuDeviceId((prev) => (prev === deviceId ? null : deviceId));
    };

    const handleCloseMenu = () => {
        setOpenMenuDeviceId(null);
    };

    return (
        <div
            ref={tableWrapperRef}
            className={styles.tableCard}
        >
            <div className={styles.tableScroll}>
                <table
                    className={styles.table}
                    aria-label="Таблица устройств Modbus"
                >
                    <thead>
                        <tr>
                            <th scope="col">Имя / Alias</th>
                            <th scope="col">Протокол и эндпоинт</th>
                            <th scope="col">ID</th>
                            <th scope="col">Число каналов</th>
                            <th scope="col">Статус</th>
                            <th
                                scope="col"
                                className={styles.thActions}
                            >
                                <span className={styles.srOnly}>Действия</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {devices.map((device) => {
                            if (!device || !device.device_id) return null;
                            return (
                                <DeviceTableRow
                                    key={device.device_id}
                                    device={device}
                                    isMenuOpen={openMenuDeviceId === device.device_id}
                                    onToggleMenu={handleToggleMenu}
                                    onCloseMenu={handleCloseMenu}
                                    onOpenDetails={onOpenDetails}
                                    onOpenEdit={onOpenEdit}
                                    onToggleDeviceEnabled={onToggleDeviceEnabled}
                                />
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default memo(DeviceTable);
