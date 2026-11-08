import { memo, useMemo, useState } from 'react';
import {
    flexRender,
    getCoreRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type SortingState,
} from '@tanstack/react-table';
import type { IDeviceConfig } from '../../types';
import { cn } from '../../utils/cn';
import { extractConnectionInfo, isDeviceConfigEnabled } from '../../utils/deviceAdapter';
import { TableCard } from '../ui';
import DeviceTableRow from './DeviceTableRow';
import styles from './DeviceTable.module.css';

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
                header: () => <span className={styles.srOnly}>Действия</span>,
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

    const rows = table.getRowModel().rows;

    return (
        <TableCard>
            <table
                className={styles.table}
                aria-label="Таблица устройств Modbus"
            >
                <thead>
                    {table.getHeaderGroups().map((headerGroup) => (
                        <tr key={headerGroup.id}>
                            {headerGroup.headers.map((header) => {
                                const canSort = header.column.getCanSort();
                                const isSorted = header.column.getIsSorted();
                                const isActions = header.id === 'actions';

                                return (
                                    <th
                                        key={header.id}
                                        scope="col"
                                        className={cn(
                                            isActions && styles.thActions,
                                            canSort && styles.thSortable,
                                        )}
                                        onClick={
                                            canSort
                                                ? header.column.getToggleSortingHandler()
                                                : undefined
                                        }
                                        title={
                                            canSort
                                                ? 'Нажмите для сортировки по этой колонке'
                                                : undefined
                                        }
                                    >
                                        {header.isPlaceholder
                                            ? null
                                            : flexRender(
                                                  header.column.columnDef.header,
                                                  header.getContext(),
                                              )}
                                        {isSorted && (
                                            <span
                                                className={styles.sortIndicator}
                                                aria-hidden="true"
                                            >
                                                {isSorted === 'asc' ? '▲' : '▼'}
                                            </span>
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    ))}
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <DeviceTableRow
                            key={row.original.device_id}
                            device={row.original}
                            onOpenDetails={onOpenDetails}
                            onOpenEdit={onOpenEdit}
                        />
                    ))}
                </tbody>
            </table>
        </TableCard>
    );
}

export default memo(DeviceTable);
