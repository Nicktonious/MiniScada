import { memo, useMemo, useState } from 'react';
import {
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from '@tanstack/react-table';
import type { IDeviceConfig } from '../../../types';
import { extractConnectionInfo, isDeviceConfigEnabled } from '../utils/deviceAdapter';
import { DataTable } from '../../../components/ui';
import DeviceTableRow from './DeviceTableRow';

export interface IDeviceTableProps {
    /** Список конфигураций устройств для отображения в таблице */
    readonly devices: readonly IDeviceConfig[];
    readonly onOpenDetails: (deviceId: string) => void;
    readonly onOpenEdit: (deviceId: string) => void;
}

/**
 * Таблица сконфигурированных Modbus-источников на вкладке «Устройства».
 * Поддерживает сортировку колонок на базе @tanstack/react-table.
 * Колонки: | Устройство | Подключение | Каналы | Статус | ⋮ |
 */
function DeviceTable({ devices, onOpenDetails, onOpenEdit }: IDeviceTableProps) {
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
