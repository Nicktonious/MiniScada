import { memo, useMemo, useState } from 'react';
import {
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from '@tanstack/react-table';
import { useDeviceConfigStore } from '../../../store/useDeviceConfigStore';
import { useIsConnected, useIsDeviceOnline } from '../../../store/useTelemetryStore';
import type { IDeviceConfig } from '../../../types';
import { cn } from '../../../utils/cn';
import { extractConnectionInfo, isDeviceConfigEnabled } from '../utils/deviceAdapter';
import { getDeviceStatusMeta } from '../../../utils/statusUtils';
import { DataTable, KebabMenu, StatusBadge, type IKebabMenuItem } from '../../../components/ui';
import styles from './DeviceTable.module.css';

export interface IDeviceTableProps {
    readonly devices: readonly IDeviceConfig[];
    readonly onOpenDetails: (deviceId: string) => void;
    readonly onOpenEdit: (deviceId: string) => void;
}

interface ChannelCountsCellProps {
    readonly totalChannels: number;
    readonly diCount: number;
    readonly doCount: number;
    readonly aiCount: number;
    readonly hiddenCount: number;
}

function ChannelCountsCell({
    totalChannels,
    diCount,
    doCount,
    aiCount,
    hiddenCount,
}: ChannelCountsCellProps) {
    return (
        <td className={styles.cellChannels}>
            <div className={styles.channelsSummary}>
                <strong>{totalChannels}</strong> каналов
            </div>
            {totalChannels > 0 && (
                <div className={styles.typesRow}>
                    {diCount > 0 && <span className={styles.typeBadge}>DI: {diCount}</span>}
                    {doCount > 0 && <span className={styles.typeBadge}>DO: {doCount}</span>}
                    {aiCount > 0 && <span className={styles.typeBadge}>AI: {aiCount}</span>}
                    {hiddenCount > 0 && (
                        <span className={styles.hiddenBadge}>скрыто: {hiddenCount}</span>
                    )}
                </div>
            )}
        </td>
    );
}

interface IDeviceTableRowProps {
    readonly device: IDeviceConfig;
    readonly onOpenDetails: (deviceId: string) => void;
    readonly onOpenEdit: (deviceId: string) => void;
}

function DeviceTableRow({ device, onOpenDetails, onOpenEdit }: IDeviceTableRowProps) {
    const deviceId = device.device_id;
    const isConnected = useIsConnected();
    const isDeviceOnline = useIsDeviceOnline(deviceId);
    const toggleDeviceEnabled = useDeviceConfigStore((state) => state.toggleDeviceEnabled);

    const isConfigEnabled = isDeviceConfigEnabled(device);
    const isOnline = isConfigEnabled && isDeviceOnline;
    const connectionInfo = extractConnectionInfo(device);

    const channels = device.channels || [];
    const totalChannels = channels.length;
    let diCount = 0;
    let doCount = 0;
    let aiCount = 0;
    let hiddenCount = 0;

    for (const c of channels) {
        if (c.type === 'DI') diCount++;
        else if (c.type === 'DO') doCount++;
        else if (c.type === 'AI') aiCount++;
        if (c.hidden) hiddenCount++;
    }

    const menuItems: IKebabMenuItem[] = [
        { label: 'Подробнее', onClick: () => onOpenDetails(deviceId) },
        { label: 'Редактировать', onClick: () => onOpenEdit(deviceId) },
        {
            label: isConfigEnabled ? 'Выключить' : 'Включить',
            variant: isConfigEnabled ? 'danger' : 'success',
            onClick: () => void toggleDeviceEnabled(deviceId, !isConfigEnabled),
        },
    ];

    return (
        <tr className={cn(styles.row, !isConfigEnabled && styles.rowDisabled)}>
            <td className={styles.cellName}>
                <button
                    type="button"
                    className={styles.nameLinkBtn}
                    onClick={() => onOpenDetails(deviceId)}
                    title="Открыть подробную карточку устройства"
                >
                    {device.name || 'Без названия'}
                </button>
                <div className={styles.subMetaRow}>
                    <code className={styles.subId}>{deviceId}</code>
                    {device.description && (
                        <span className={styles.subDescription}>{device.description}</span>
                    )}
                </div>
            </td>

            <td className={styles.cellConnection}>
                <span className={styles.endpointText}>{connectionInfo.endpoint}</span>
                <span className={styles.timeoutMeta}>
                    Slave {connectionInfo.slaveId} · опрос {connectionInfo.polling}
                </span>
            </td>

            <ChannelCountsCell
                totalChannels={totalChannels}
                diCount={diCount}
                doCount={doCount}
                aiCount={aiCount}
                hiddenCount={hiddenCount}
            />

            <td className={styles.cellStatus}>
                <StatusBadge {...getDeviceStatusMeta(isConfigEnabled, isOnline, isConnected)} />
            </td>

            <td className={styles.cellActions}>
                <KebabMenu
                    items={menuItems}
                    ariaLabel={`Действия для устройства ${device.name || deviceId}`}
                />
            </td>
        </tr>
    );
}

/**
 * Таблица сконфигурированных Modbus-источников на вкладке «Устройства».
 * Поддерживает сортировку колонок на базе @tanstack/react-table.
 */
export function DeviceTable({ devices, onOpenDetails, onOpenEdit }: IDeviceTableProps) {
    const [sorting, setSorting] = useState<SortingState>([]);

    const safeDevices = useMemo(
        () => devices.filter((d): d is IDeviceConfig => Boolean(d && d.device_id)),
        [devices],
    );

    const columns = useMemo<ColumnDef<IDeviceConfig>[]>(
        () => [
            {
                id: 'name',
                header: 'Устройство',
                accessorFn: (row) => row.name || row.device_id,
                enableSorting: true,
            },
            {
                id: 'connection',
                header: 'Подключение',
                accessorFn: (row) => extractConnectionInfo(row).endpoint,
                enableSorting: true,
            },
            {
                id: 'channels',
                header: 'Каналы',
                accessorFn: (row) => row.channels?.length || 0,
                enableSorting: true,
            },
            {
                id: 'status',
                header: 'Статус',
                accessorFn: (row) => (isDeviceConfigEnabled(row) ? 1 : 0),
                enableSorting: true,
            },
            {
                id: 'actions',
                header: '',
                enableSorting: false,
            },
        ],
        [],
    );

    const table = useReactTable({
        data: safeDevices,
        columns,
        state: {
            sorting,
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    return (
        <DataTable
            table={table}
            ariaLabel="Таблица устройств Modbus"
            renderRow={(row) => (
                <DeviceTableRow
                    key={row.original.device_id}
                    device={row.original}
                    onOpenDetails={onOpenDetails}
                    onOpenEdit={onOpenEdit}
                />
            )}
        />
    );
}

export default memo(DeviceTable);
