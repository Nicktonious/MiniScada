import { useMemo, useState } from 'react';
import {
    getCoreRowModel,
    getExpandedRowModel,
    getGroupedRowModel,
    getSortedRowModel,
    useReactTable,
    type ExpandedState,
    type GroupingState,
    type SortingState,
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
import { getDeviceStatusBadge } from '../../../utils/statusUtils';
import type { IFilterToolbarProps, ISummaryMetric } from '../../../components/ui';
import {
    getChannelsTableColumns,
    type IFlattenedChannelItem,
} from '../components/channelsTableColumns';
import { createChannelFilterEngine } from '../utils/channelFilterEngine';
import { useFilterEngine } from '../../../utils/filtering';

export type GroupByMode = 'none' | 'source' | 'type' | 'status';
export type ChannelStatusFilter = typeof FILTER_ALL | 'online' | 'offline' | 'disabled';

export type { IFlattenedChannelItem };

const TYPE_NAMES = CHANNEL_TYPE_LABELS;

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
    readonly summaryMetrics: readonly ISummaryMetric[];
    readonly filterToolbarProps: IFilterToolbarProps;
    readonly totalChannelsCount: number;
    readonly hasActiveFilters: boolean;
}

export function useChannelsTable(): IUseChannelsTableResult {
    const safeDevices = useDevices();
    const isConnected = useIsConnected();
    const devicesRuntime = useTelemetryStore((state) => state.devices);
    const channelsRuntime = useTelemetryStore((state) => state.channels);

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

    // ООП-движок фильтрации каналов
    const channelEngine = useMemo(
        () => createChannelFilterEngine(safeDevices),
        [safeDevices],
    );

    const {
        filteredItems,
        searchQuery,
        setSearchQuery,
        filterValues,
        setFilterValue,
        resetFilters: resetFilterEngine,
        descriptors,
        activeFiltersCount,
        hasActiveFilters: hasActiveEngineFilters,
    } = useFilterEngine({
        engine: channelEngine,
        items: allChannelItems,
    });

    const groupBy = (filterValues.groupBy as GroupByMode) || 'none';

    // Преобразование режима группировки в grouping
    const grouping: GroupingState = useMemo(() => {
        if (groupBy === 'none') return [];
        return [groupBy];
    }, [groupBy]);

    // Декларативная колоночная конфигурация TanStack Table
    const columns = useMemo(() => getChannelsTableColumns(), []);

    const table = useReactTable<IFlattenedChannelItem>({
        data: filteredItems as IFlattenedChannelItem[],
        columns,
        state: {
            grouping,
            sorting,
            expanded,
        },
        onSortingChange: setSorting,
        onExpandedChange: setExpanded,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getGroupedRowModel: getGroupedRowModel(),
        getExpandedRowModel: getExpandedRowModel(),
    });

    const onlineChannelsCount = useMemo(
        () => allChannelItems.filter((i) => i.isOnline).length,
        [allChannelItems],
    );

    const configuredChannelsCount = useMemo(
        () => allChannelItems.filter((i) => i.isConfigEnabled).length,
        [allChannelItems],
    );

    const handleResetAll = () => {
        resetFilterEngine();
        setSorting([]);
    };

    const hasActiveFilters = hasActiveEngineFilters || sorting.length > 0;
    const tableRows = table.getRowModel().rows;

    const summaryMetrics: readonly ISummaryMetric[] = useMemo(
        () => [
            {
                label: 'Всего каналов I/O',
                value: allChannelItems.length,
                tone: 'neutral',
            },
            {
                label: 'В сети (Онлайн)',
                value: onlineChannelsCount,
                subValue: `из ${configuredChannelsCount} активных`,
                tone: onlineChannelsCount > 0 ? 'online' : 'neutral',
            },
            {
                label: 'Показано в реестре',
                value: filteredItems.length,
                subValue: `из ${allChannelItems.length}`,
                tone: hasActiveFilters ? 'accent' : 'neutral',
            },
            {
                label: 'Источников Modbus',
                value: safeDevices.length,
                tone: 'neutral',
            },
        ],
        [
            allChannelItems.length,
            onlineChannelsCount,
            configuredChannelsCount,
            filteredItems.length,
            hasActiveFilters,
            safeDevices.length,
        ],
    );

    const filterToolbarProps: IFilterToolbarProps = useMemo(
        () => ({
            search: {
                value: searchQuery,
                onChange: setSearchQuery,
                placeholder: 'Найти канал по имени, ID или источнику…',
                label: 'Поиск по каналам',
            },
            descriptors,
            filterValues,
            onFilterChange: setFilterValue,
            activeFiltersCount,
            onReset: handleResetAll,
        }),
        [
            searchQuery,
            setSearchQuery,
            descriptors,
            filterValues,
            setFilterValue,
            activeFiltersCount,
        ],
    );

    return {
        table,
        tableRows,
        summaryMetrics,
        filterToolbarProps,
        totalChannelsCount: allChannelItems.length,
        hasActiveFilters,
    };
}
