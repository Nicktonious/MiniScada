import { useMemo, useState } from 'react';
import {
    getCoreRowModel,
    getExpandedRowModel,
    getFilteredRowModel,
    getGroupedRowModel,
    getSortedRowModel,
    useReactTable,
    type ExpandedState,
    type FilterFn,
    type GroupingState,
    type SortingState,
    type ColumnFiltersState,
    type Table,
    type Row,
} from '@tanstack/react-table';
import { useDevices } from '../../../store/useDeviceConfigStore';
import { FILTER_ALL } from '../../../constants/filters';
import {
    isDeviceOnlineState,
    useIsConnected,
    useTelemetryStore,
} from '../../../store/useTelemetryStore';
import {
    CHANNEL_TYPE_LABELS,
    type ChannelType,
    TELEMETRY_QUALITY_COMM_FAILURE,
} from '../../../types';
import { isDeviceConfigEnabled } from '../../devices/utils/deviceAdapter';
import { getDeviceStatusBadge } from '../../devices/components/DeviceStatusBadge';
import type { IFilterBarProps, IPageStatItem } from '../../../components/ui';
import {
    getChannelsTableColumns,
    type IFlattenedChannelItem,
} from '../components/channelsTableColumns';

export type GroupByMode = 'none' | 'source' | 'type' | 'status';
export type ChannelStatusFilter = typeof FILTER_ALL | 'online' | 'offline' | 'disabled';

export type { IFlattenedChannelItem };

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

export interface IUseChannelsTableResult {
    readonly table: Table<IFlattenedChannelItem>;
    readonly tableRows: readonly Row<IFlattenedChannelItem>[];
    readonly headerStats: readonly IPageStatItem[];
    readonly filterBarProps: IFilterBarProps;
}

export function useChannelsTable(): IUseChannelsTableResult {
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
    const columns = useMemo(() => getChannelsTableColumns(), []);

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

    // Преобразование режима группировки в grouping
    const grouping: GroupingState = useMemo(() => {
        if (groupBy === 'none') return [];
        return [groupBy];
    }, [groupBy]);

    const table = useReactTable<IFlattenedChannelItem>({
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
        getSortedRowModel: getSortedRowModel(),
        getGroupedRowModel: getGroupedRowModel(),
        getExpandedRowModel: getExpandedRowModel(),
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

    const headerStats: readonly IPageStatItem[] = useMemo(
        () => [
            {
                label: 'Показано',
                value: `${filteredCount} из ${allChannelItems.length}`,
            },
            {
                label: 'В сети',
                value: `${onlineChannelsCount}/${allChannelItems.length} онлайн`,
            },
        ],
        [filteredCount, allChannelItems.length, onlineChannelsCount],
    );

    const filterBarProps: IFilterBarProps = useMemo(
        () => ({
            search: {
                value: searchQuery,
                onChange: setSearchQuery,
                placeholder: 'Найти канал…',
                label: 'Поиск по имени / ID',
            },
            filters: [
                {
                    id: 'source',
                    label: 'Источник',
                    value: sourceFilter,
                    onChange: (val) => setSourceFilter(val),
                    options: [
                        { value: FILTER_ALL, label: `Все источники (${safeDevices.length})` },
                        ...safeDevices.map((dev) => ({
                            value: dev.device_id,
                            label: `${dev.name || dev.device_id} (${dev.device_id})`,
                        })),
                    ],
                },
                {
                    id: 'type',
                    label: 'Тип канала',
                    value: typeFilter,
                    onChange: (val) => setTypeFilter(val as typeof FILTER_ALL | ChannelType),
                    options: [
                        { value: FILTER_ALL, label: 'Все типы (DI / DO / AI)' },
                        ...Object.entries(CHANNEL_TYPE_LABELS).map(([value, label]) => ({
                            value,
                            label,
                        })),
                    ],
                },
                {
                    id: 'status',
                    label: 'Статус',
                    value: statusFilter,
                    onChange: (val) => setStatusFilter(val as ChannelStatusFilter),
                    options: [
                        { value: FILTER_ALL, label: 'Все статусы' },
                        { value: 'online', label: 'Только Online' },
                        { value: 'offline', label: 'Только Offline (ошибка связи)' },
                        { value: 'disabled', label: 'Отключенные / Скрытые' },
                    ],
                },
                {
                    id: 'groupBy',
                    label: 'Группировка',
                    value: groupBy,
                    onChange: (val) => setGroupBy(val as GroupByMode),
                    options: [
                        { value: 'none', label: 'Без группировки' },
                        { value: 'source', label: 'По источникам' },
                        { value: 'type', label: 'По типу канала' },
                        { value: 'status', label: 'По статусу' },
                    ],
                },
            ],
            hasActiveFilters,
            onReset: handleResetFilters,
            resetLabel: 'Сбросить фильтры и группировку',
        }),
        [
            searchQuery,
            sourceFilter,
            typeFilter,
            statusFilter,
            groupBy,
            safeDevices,
            hasActiveFilters,
        ],
    );

    return {
        table,
        tableRows,
        headerStats,
        filterBarProps,
    };
}
