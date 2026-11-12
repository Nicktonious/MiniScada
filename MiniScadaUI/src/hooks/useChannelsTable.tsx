import { useMemo, useState } from 'react';
import {
    getCoreRowModel,
    getExpandedRowModel,
    getFilteredRowModel,
    getGroupedRowModel,
    getSortedRowModel,
    useReactTable,
    type ColumnDef,
    type ColumnFiltersState,
    type ExpandedState,
    type FilterFn,
    type GroupingState,
    type SortingState,
} from '@tanstack/react-table';
import { useDevices } from '../store/useDeviceConfigStore';
import { FILTER_ALL } from '../constants/filters';
import {
    isDeviceOnlineState,
    useIsConnected,
    useTelemetryStore,
} from '../store/useTelemetryStore';
import {
    CHANNEL_TYPE_LABELS,
    type ChannelType,
    type IChannel,
    type IDeviceConfig,
    TELEMETRY_QUALITY_COMM_FAILURE,
} from '../types';
import { getChannelAddress, getChannelDisplayName } from '../utils/channelUtils';
import { isDeviceConfigEnabled } from '../utils/deviceAdapter';
import { AnalogChannelIndicator, DigitalChannelIndicator } from '../components/ChannelIndicators';
import { getDeviceStatusBadge } from '../components/DeviceStatusBadge/DeviceStatusBadge';
import { ChannelTypeBadge, StatusBadge } from '../components/ui';
import styles from '../components/ChannelsOverview/ChannelsOverview.module.css';

export type GroupByMode = 'none' | 'source' | 'type' | 'status';
export type ChannelStatusFilter = typeof FILTER_ALL | 'online' | 'offline' | 'disabled';

export interface IFlattenedChannelItem {
    readonly key: string;
    readonly device: IDeviceConfig;
    readonly channel: IChannel;
    readonly isConfigEnabled: boolean;
    readonly isOnline: boolean;
    readonly statusCategoryLabel: string;
}

const TYPE_NAMES = CHANNEL_TYPE_LABELS;

/**
 * Пользовательская функция глобального поиска по каналу и источнику.
 */
const channelGlobalFilterFn: FilterFn<IFlattenedChannelItem> = (
    row,
    _columnId,
    filterValue: string,
) => {
    const query = String(filterValue).trim().toLowerCase();
    if (!query) return true;

    const item = row.original;
    const alias = item.channel.alias?.toLowerCase() || '';
    const name = item.channel.name?.toLowerCase() || '';
    const id = item.channel.channel_id.toLowerCase();
    const devName = (item.device.name || item.device.device_id).toLowerCase();

    return (
        alias.includes(query) ||
        name.includes(query) ||
        id.includes(query) ||
        devName.includes(query)
    );
};

export function formatGroupTitle(columnId: string, value: unknown): string {
    const strVal = String(value);
    if (columnId === 'source') {
        return `Источник: ${strVal}`;
    }
    if (columnId === 'type') {
        return `Тип: ${TYPE_NAMES[strVal as ChannelType] || strVal}`;
    }
    if (columnId === 'status') {
        return `Статус: ${strVal}`;
    }
    return strVal;
}

export function useChannelsTable() {
    const safeDevices = useDevices();
    const isConnected = useIsConnected();
    const devicesRuntime = useTelemetryStore((state) => state.devices);
    const channelsRuntime = useTelemetryStore((state) => state.channels);

    // Локальный стейт фильтрации и группировки
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [sourceFilter, setSourceFilter] = useState<string>(FILTER_ALL);
    const [typeFilter, setTypeFilter] = useState<string>(FILTER_ALL);
    const [statusFilter, setStatusFilter] = useState<ChannelStatusFilter>(FILTER_ALL);
    const [groupBy, setGroupBy] = useState<GroupByMode>('none');
    const [sorting, setSorting] = useState<SortingState>([]);
    const [expanded, setExpanded] = useState<ExpandedState>(true);

    const allChannelItems: readonly IFlattenedChannelItem[] = useMemo(() => {
        const items: IFlattenedChannelItem[] = [];

        for (const dev of safeDevices) {
            if (!dev || !dev.device_id) continue;
            const devEnabled = isDeviceConfigEnabled(dev);
            const devRuntime = devicesRuntime[dev.device_id];
            const devOnline = devEnabled && isDeviceOnlineState(isConnected, devRuntime);

            const channels = Array.isArray(dev.channels) ? dev.channels : [];
            for (const ch of channels) {
                if (!ch || !ch.channel_id) continue;
                const chRuntime = channelsRuntime[ch.channel_id];
                const chCommOk = chRuntime?.quality !== TELEMETRY_QUALITY_COMM_FAILURE;
                const isConfigEnabled = devEnabled && !ch.hidden;
                const isOnline = isConfigEnabled && devOnline && chCommOk;
                const statusBadge = getDeviceStatusBadge(isConfigEnabled, isOnline);
                const statusCategoryLabel = statusBadge.label;

                items.push({
                    key: `${dev.device_id}::${ch.channel_id}`,
                    device: dev,
                    channel: ch,
                    isConfigEnabled,
                    isOnline,
                    statusCategoryLabel,
                });
            }
        }

        return items;
    }, [safeDevices, isConnected, devicesRuntime, channelsRuntime]);

    // Декларативная колоночная конфигурация TanStack Table
    const columns = useMemo<ColumnDef<IFlattenedChannelItem>[]>(
        () => [
            {
                id: 'name',
                header: 'Имя',
                accessorFn: (row) => getChannelDisplayName(row.channel),
                enableSorting: true,
                cell: ({ row }) => {
                    const item = row.original;
                    const displayName = getChannelDisplayName(item.channel);
                    const hasDistinctId = displayName !== item.channel.channel_id;

                    return (
                        <div className={styles.cellName}>
                            <div className={styles.nameHeader}>
                                <span className={styles.channelTitle}>{displayName}</span>
                                {item.channel.hidden && (
                                    <span className={styles.hiddenBadge}>Скрыт</span>
                                )}
                            </div>
                            {hasDistinctId && (
                                <code className={styles.subId}>{item.channel.channel_id}</code>
                            )}
                        </div>
                    );
                },
            },
            {
                id: 'source',
                header: 'Источник',
                accessorFn: (row) => row.device.name || row.device.device_id,
                enableSorting: true,
                enableGrouping: true,
                filterFn: (row, _colId, filterValue) => {
                    return filterValue === 'ALL' || row.original.device.device_id === filterValue;
                },
                cell: ({ row }) => {
                    const item = row.original;
                    return (
                        <div className={styles.cellSource}>
                            <span className={styles.sourceName}>
                                {item.device.name || item.device.device_id}
                            </span>
                            <span className={styles.sourceMeta}>
                                {item.device.device_id} • Slave #{item.device.slave_id ?? 1}
                            </span>
                        </div>
                    );
                },
            },
            {
                id: 'type',
                header: 'Тип',
                accessorFn: (row) => row.channel.type,
                enableSorting: true,
                enableGrouping: true,
                filterFn: (row, _colId, filterValue) => {
                    return filterValue === 'ALL' || row.original.channel.type === filterValue;
                },
                cell: ({ row }) => {
                    const item = row.original;
                    const address = getChannelAddress(item.channel);

                    return (
                        <div className={styles.cellType}>
                            <ChannelTypeBadge type={item.channel.type} />
                            <span className={styles.addressMeta}>рег. #{address}</span>
                        </div>
                    );
                },
            },
            {
                id: 'value',
                header: 'Последнее значение',
                enableSorting: false,
                enableGrouping: false,
                cell: ({ row }) => {
                    const item = row.original;
                    if (!item.isConfigEnabled) {
                        return (
                            <span
                                className={styles.valueMuted}
                                title="Источник отключен или канал скрыт"
                            >
                                —
                            </span>
                        );
                    }
                    return item.channel.type === 'AI' ? (
                        <AnalogChannelIndicator
                            channel={item.channel}
                            showLabel={false}
                        />
                    ) : (
                        <DigitalChannelIndicator
                            channel={item.channel}
                            showLabel={false}
                            showStatusText
                        />
                    );
                },
            },
            {
                id: 'status',
                header: 'Статус',
                accessorFn: (row) => row.statusCategoryLabel,
                enableSorting: true,
                enableGrouping: true,
                filterFn: (row, _colId, filterValue) => {
                    if (filterValue === 'all') return true;
                    if (filterValue === 'online') return row.original.isOnline;
                    if (filterValue === 'offline')
                        return !row.original.isOnline && row.original.isConfigEnabled;
                    if (filterValue === 'disabled') return !row.original.isConfigEnabled;
                    return true;
                },
                cell: ({ row }) => {
                    const item = row.original;
                    return (
                        <StatusBadge
                            variant={
                                !item.isConfigEnabled
                                    ? 'disabled'
                                    : item.isOnline
                                      ? 'online'
                                      : 'offline'
                            }
                            label={item.statusCategoryLabel}
                        />
                    );
                },
            },
        ],
        [],
    );

    // Преобразование внешнего стейта фильтров в columnFilters
    const columnFilters: ColumnFiltersState = useMemo(() => {
        const filters: ColumnFiltersState = [];
        if (sourceFilter !== FILTER_ALL) {
            filters.push({ id: 'source', value: sourceFilter });
        }
        if (typeFilter !== FILTER_ALL) {
            filters.push({ id: 'type', value: typeFilter });
        }
        if (statusFilter !== FILTER_ALL) {
            filters.push({ id: 'status', value: statusFilter });
        }
        return filters;
    }, [sourceFilter, typeFilter, statusFilter]);

    // Преобразование groupBy в группировку колонок TanStack
    const grouping: GroupingState = useMemo(() => {
        if (groupBy === 'source') return ['source'];
        if (groupBy === 'type') return ['type'];
        if (groupBy === 'status') return ['status'];
        return [];
    }, [groupBy]);

    // Инициализация экземпляра TanStack Table
    const table = useReactTable({
        data: allChannelItems as IFlattenedChannelItem[],
        columns,
        state: {
            globalFilter: searchQuery,
            columnFilters,
            grouping,
            sorting,
            expanded,
        },
        globalFilterFn: channelGlobalFilterFn,
        onGlobalFilterChange: setSearchQuery,
        onSortingChange: setSorting,
        onExpandedChange: setExpanded,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getGroupedRowModel: getGroupedRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getExpandedRowModel: getExpandedRowModel(),
        autoResetExpanded: false,
    });

    const onlineChannelsCount = useMemo(
        () => allChannelItems.filter((i) => i.isOnline).length,
        [allChannelItems],
    );

    const handleResetFilters = () => {
        setSearchQuery('');
        setSourceFilter(FILTER_ALL);
        setTypeFilter(FILTER_ALL);
        setStatusFilter(FILTER_ALL);
        setGroupBy('none');
        setSorting([]);
    };

    const hasActiveFilters =
        searchQuery.trim() !== '' ||
        sourceFilter !== FILTER_ALL ||
        typeFilter !== FILTER_ALL ||
        statusFilter !== FILTER_ALL ||
        groupBy !== 'none' ||
        sorting.length > 0;

    const tableRows = table.getRowModel().rows;
    const filteredCount = table.getFilteredRowModel().rows.length;

    return {
        safeDevices,
        searchQuery,
        setSearchQuery,
        sourceFilter,
        setSourceFilter,
        typeFilter,
        setTypeFilter,
        statusFilter,
        setStatusFilter,
        groupBy,
        setGroupBy,
        allChannelItems,
        columns,
        table,
        tableRows,
        filteredCount,
        onlineChannelsCount,
        hasActiveFilters,
        handleResetFilters,
    };
}
