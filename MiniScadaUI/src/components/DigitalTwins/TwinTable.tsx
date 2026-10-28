import {
    isDeviceOnlineState,
    useIsConnected,
    useTelemetryStore,
} from '../../store/useTelemetryStore';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../types/digitalTwin';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../../utils/deviceAdapter';
import {
    KebabMenu,
    StatusBadge,
    TableCard,
    type IKebabMenuItem,
    type StatusBadgeVariant,
} from '../ui';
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
    readonly onOpenDetails: (twin: IDigitalTwin) => void;
    readonly onOpenEdit: (twin: IDigitalTwin) => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
    readonly onDeleteTwin: (twin: IDigitalTwin) => void;
}

function TwinRow({
    twin,
    devicesMap,
    onOpenDetails,
    onOpenEdit,
    onExportTwin,
    onDeleteTwin,
}: TwinRowProps) {
    const isConnected = useIsConnected();
    const telemetryDevices = useTelemetryStore((state) => state.devices);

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

    let statusVariant: StatusBadgeVariant = 'offline';
    let statusText = 'Offline';

    if (totalChannels === 0) {
        statusVariant = 'disabled';
        statusText = 'Нет каналов';
    } else if (onlineCount === totalChannels) {
        statusVariant = 'online';
        statusText = 'Online';
    } else if (onlineCount > 0) {
        statusVariant = 'warning';
        statusText = `Частично (${onlineCount}/${totalChannels})`;
    }

    const propEntries = Object.entries(twin.properties || {});
    const relationsCount = twin.relations?.length ?? 0;

    const menuItems: IKebabMenuItem[] = [
        { label: 'Подробнее', onClick: () => onOpenDetails(twin) },
        { label: 'Редактировать', onClick: () => onOpenEdit(twin) },
        { label: 'Экспорт JSON', onClick: () => onExportTwin(twin) },
        {
            label: 'Удалить',
            variant: 'danger',
            dividerBefore: true,
            onClick: () => onDeleteTwin(twin),
        },
    ];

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
                <StatusBadge
                    variant={statusVariant}
                    label={statusText}
                />
            </td>

            <td className={styles.colActions}>
                <KebabMenu
                    ariaLabel={`Действия для двойника ${twin.name}`}
                    items={menuItems}
                />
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
    const devicesMap = new Map<string, IDeviceConfigCompat>(devices.map((d) => [d.device_id, d]));

    return (
        <TableCard>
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
                            onOpenDetails={onOpenDetails}
                            onOpenEdit={onOpenEdit}
                            onExportTwin={onExportTwin}
                            onDeleteTwin={onDeleteTwin}
                        />
                    ))}
                </tbody>
            </table>
        </TableCard>
    );
}
