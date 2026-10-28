import { useEffect, useRef, useState } from 'react';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../types/digitalTwin';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../../utils/deviceAdapter';
import {
    isDeviceOnlineState,
    useIsConnected,
    useTelemetryStore,
} from '../../store/useTelemetryStore';
import styles from './TwinTable.module.css';

export interface TwinTableProps {
    readonly twins: readonly IDigitalTwin[];
    readonly devices: readonly IDeviceConfigCompat[];
    readonly onOpenDetails: (twin: IDigitalTwin) => void;
    readonly onOpenEdit: (twin: IDigitalTwin) => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
    readonly onDeleteTwin: (twin: IDigitalTwin) => void;
}

interface TwinRowProps {
    readonly twin: IDigitalTwin;
    readonly devicesMap: ReadonlyMap<string, IDeviceConfigCompat>;
    readonly isMenuOpen: boolean;
    readonly onToggleMenu: (twinId: string) => void;
    readonly onCloseMenu: () => void;
    readonly onOpenDetails: (twin: IDigitalTwin) => void;
    readonly onOpenEdit: (twin: IDigitalTwin) => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
    readonly onDeleteTwin: (twin: IDigitalTwin) => void;
}

function TwinRow({
    twin,
    devicesMap,
    isMenuOpen,
    onToggleMenu,
    onCloseMenu,
    onOpenDetails,
    onOpenEdit,
    onExportTwin,
    onDeleteTwin,
}: TwinRowProps) {
    const isConnected = useIsConnected();
    const telemetryDevices = useTelemetryStore((state) => state.devices);

    // Анализируем привязанные каналы и их живой статус
    const totalChannels = twin.channels.length;
    const uniqueDeviceIds = new Set(twin.channels.map((c) => c.device_id));
    let onlineCount = 0;
    let unresolvedCount = 0;

    for (const ch of twin.channels) {
        const devCfg = devicesMap.get(ch.device_id);
        const chCfg = devCfg?.channels?.find((c) => c.channel_id === ch.channel_id);
        if (!devCfg || !chCfg) {
            unresolvedCount += 1;
            continue;
        }

        const isConfigEnabled = isDeviceConfigEnabled(devCfg);
        const runtimeDev = telemetryDevices[ch.device_id];
        const isOnline = isConfigEnabled && isDeviceOnlineState(isConnected, runtimeDev);
        if (isOnline) {
            onlineCount += 1;
        }
    }

    let statusKind: 'online' | 'partial' | 'offline' | 'empty' = 'offline';
    let statusText = 'Offline';

    if (totalChannels === 0) {
        statusKind = 'empty';
        statusText = 'Нет каналов';
    } else if (onlineCount === totalChannels) {
        statusKind = 'online';
        statusText = 'Online';
    } else if (onlineCount > 0) {
        statusKind = 'partial';
        statusText = `Частично (${onlineCount}/${totalChannels})`;
    }

    const propEntries = Object.entries(twin.properties || {});
    const relationsCount = twin.relations?.length ?? 0;

    return (
        <tr
            className={styles.row}
            onDoubleClick={() => onOpenDetails(twin)}
            title="Двойной клик — открыть карточку цифрового двойника"
        >
            <td className={styles.colName}>
                <button
                    type="button"
                    className={styles.nameButton}
                    onClick={() => onOpenDetails(twin)}
                >
                    {twin.name}
                </button>
                {twin.description && (
                    <span className={styles.subDescription}>{twin.description}</span>
                )}
            </td>

            <td className={styles.colType}>
                <span className={styles.typeBadge}>{TWIN_TYPE_LABELS[twin.type] || twin.type}</span>
            </td>

            <td className={styles.colId}>
                <code className={styles.idBadge}>{twin.twin_id}</code>
            </td>

            <td className={styles.colMeta}>
                <div className={styles.metaSummary}>
                    <span className={styles.metaChip}>
                        Свойств: <strong>{propEntries.length}</strong>
                    </span>
                    <span className={styles.metaChip}>
                        Связей: <strong>{relationsCount}</strong>
                    </span>
                </div>
                {propEntries.length > 0 && (
                    <div className={styles.propsPreview}>
                        {propEntries.slice(0, 2).map(([k, v]) => (
                            <span
                                key={k}
                                className={styles.propTag}
                            >
                                {k}: {String(v)}
                            </span>
                        ))}
                        {propEntries.length > 2 && (
                            <span className={styles.propMore}>+{propEntries.length - 2}</span>
                        )}
                    </div>
                )}
            </td>

            <td className={styles.colChannels}>
                <div className={styles.channelsSummary}>
                    <span className={styles.channelsTotal}>{totalChannels}</span>
                    <span className={styles.channelsBreakdown}>
                        из {uniqueDeviceIds.size} источн.
                    </span>
                    {unresolvedCount > 0 && (
                        <span
                            className={styles.unresolvedBadge}
                            title="Часть каналов ссылается на отсутствующие в текущей конфигурации устройства или регистры"
                        >
                            ! не найдено: {unresolvedCount}
                        </span>
                    )}
                </div>
            </td>

            <td className={styles.colStatus}>
                <span
                    className={`${styles.statusBadge} ${
                        statusKind === 'online'
                            ? styles.statusOnline
                            : statusKind === 'partial'
                              ? styles.statusPartial
                              : statusKind === 'empty'
                                ? styles.statusEmpty
                                : styles.statusOffline
                    }`}
                >
                    <span className={styles.statusDot} />
                    {statusText}
                </span>
            </td>

            <td className={styles.colActions}>
                <div className={styles.menuContainer}>
                    <button
                        type="button"
                        className={styles.kebabBtn}
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggleMenu(twin.twin_id);
                        }}
                        aria-label={`Действия для двойника ${twin.name}`}
                        aria-expanded={isMenuOpen}
                    >
                        ⋮
                    </button>

                    {isMenuOpen && (
                        <div
                            className={styles.dropdownMenu}
                            role="menu"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                type="button"
                                role="menuitem"
                                className={styles.menuItem}
                                onClick={() => {
                                    onCloseMenu();
                                    onOpenDetails(twin);
                                }}
                            >
                                Подробнее
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className={styles.menuItem}
                                onClick={() => {
                                    onCloseMenu();
                                    onOpenEdit(twin);
                                }}
                            >
                                Редактировать
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className={styles.menuItem}
                                onClick={() => {
                                    onCloseMenu();
                                    onExportTwin(twin);
                                }}
                            >
                                Экспорт JSON
                            </button>
                            <div className={styles.menuDivider} />
                            <button
                                type="button"
                                role="menuitem"
                                className={`${styles.menuItem} ${styles.menuItemDanger}`}
                                onClick={() => {
                                    onCloseMenu();
                                    onDeleteTwin(twin);
                                }}
                            >
                                Удалить
                            </button>
                        </div>
                    )}
                </div>
            </td>
        </tr>
    );
}

export default function TwinTable({
    twins,
    devices,
    onOpenDetails,
    onOpenEdit,
    onExportTwin,
    onDeleteTwin,
}: TwinTableProps) {
    const [openMenuTwinId, setOpenMenuTwinId] = useState<string | null>(null);
    const tableWrapperRef = useRef<HTMLDivElement | null>(null);

    const devicesMap = new Map<string, IDeviceConfigCompat>(devices.map((d) => [d.device_id, d]));

    useEffect(() => {
        if (!openMenuTwinId) return;

        const handleOutsideClick = (e: MouseEvent) => {
            if (tableWrapperRef.current && !tableWrapperRef.current.contains(e.target as Node)) {
                setOpenMenuTwinId(null);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpenMenuTwinId(null);
            }
        };

        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('click', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [openMenuTwinId]);

    const handleToggleMenu = (twinId: string) => {
        setOpenMenuTwinId((prev) => (prev === twinId ? null : twinId));
    };

    return (
        <div
            ref={tableWrapperRef}
            className={styles.tableContainer}
            onClick={() => setOpenMenuTwinId(null)}
        >
            <div className={styles.tableScroll}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th>Имя / Описание</th>
                            <th>Тип</th>
                            <th>ID</th>
                            <th>Метаданные</th>
                            <th>Каналы</th>
                            <th>Статус</th>
                            <th
                                className={styles.thActions}
                                aria-label="Действия"
                            />
                        </tr>
                    </thead>
                    <tbody>
                        {twins.map((twin) => (
                            <TwinRow
                                key={twin.twin_id}
                                twin={twin}
                                devicesMap={devicesMap}
                                isMenuOpen={openMenuTwinId === twin.twin_id}
                                onToggleMenu={handleToggleMenu}
                                onCloseMenu={() => setOpenMenuTwinId(null)}
                                onOpenDetails={onOpenDetails}
                                onOpenEdit={onOpenEdit}
                                onExportTwin={onExportTwin}
                                onDeleteTwin={onDeleteTwin}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
