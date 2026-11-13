import { memo } from 'react';
import { flexRender, type Row } from '@tanstack/react-table';
import { FILTER_ALL } from '../../constants/filters';
import {
    formatGroupTitle,
    useChannelsTable,
    type ChannelStatusFilter,
    type GroupByMode,
    type IFlattenedChannelItem,
} from '../../hooks/useChannelsTable';
import { CHANNEL_TYPE_LABELS, type ChannelType } from '../../types';
import { cn } from '../../utils/cn';
import { OverviewPageLayout } from '../layout';
import { EmptyState, FilterBar, PageHeader, DataTable } from '../ui';
import styles from './ChannelsOverview.module.css';

export interface IChannelsOverviewProps {
    readonly className?: string;
}

interface ChannelGroupHeaderRowProps {
    readonly row: Row<IFlattenedChannelItem>;
    readonly colSpan: number;
}

function ChannelGroupHeaderRow({ row, colSpan }: ChannelGroupHeaderRowProps) {
    const colId = row.groupingColumnId ?? '';
    const groupTitle = formatGroupTitle(colId, colId ? row.getValue(colId) : undefined);

    return (
        <tr
            className={styles.groupHeaderRow}
            onClick={row.getToggleExpandedHandler()}
            title="Нажмите, чтобы свернуть/развернуть группу"
        >
            <td
                colSpan={colSpan}
                className={styles.groupHeaderCell}
            >
                <span className={styles.groupToggleIcon}>
                    {row.getIsExpanded() ? '▾' : '▸'}
                </span>
                <strong>{groupTitle}</strong>
                <span className={styles.groupBadge}>
                    ({row.subRows.length} каналов)
                </span>
            </td>
        </tr>
    );
}

interface ChannelDataRowProps {
    readonly row: Row<IFlattenedChannelItem>;
}

function ChannelDataRow({ row }: ChannelDataRowProps) {
    const item = row.original;
    return (
        <tr
            className={cn(
                styles.row,
                !item.isConfigEnabled && styles.rowDisabled,
            )}
        >
            {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
            ))}
        </tr>
    );
}

/**
 * Вкладка «Каналы» (ChannelsOverview).
 * Табличный реестр каналов на базе @tanstack/react-table с сортировкой, фильтрацией и группировкой.
 */
export function ChannelsOverview({ className }: IChannelsOverviewProps = {}) {
    const {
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
    } = useChannelsTable();

    return (
        <OverviewPageLayout
            className={className}
            header={
                <PageHeader
                    title="Каналы"
                    subtitle="Сводный реестр каналов ввода-вывода всех источников с фильтрацией и группировкой"
                    stats={[
                        {
                            label: 'Показано',
                            value: `${filteredCount} из ${allChannelItems.length}`,
                        },
                        {
                            label: 'В сети',
                            value: `${onlineChannelsCount}/${allChannelItems.length} онлайн`,
                        },
                    ]}
                />
            }
            filterBar={
                <FilterBar
                    search={{
                        value: searchQuery,
                        onChange: setSearchQuery,
                        placeholder: 'Найти канал…',
                        label: 'Поиск по имени / ID',
                    }}
                    filters={[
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
                    ]}
                    hasActiveFilters={hasActiveFilters}
                    onReset={handleResetFilters}
                    resetLabel="Сбросить фильтры и группировку"
                />
            }
        >
            {tableRows.length > 0 ? (
                <DataTable
                    table={table}
                    ariaLabel="Таблица каналов ввода-вывода"
                    renderGroupHeader={(row) => (
                        <ChannelGroupHeaderRow
                            key={row.id}
                            row={row}
                            colSpan={columns.length}
                        />
                    )}
                    renderRow={(row) => (
                        <ChannelDataRow
                            key={row.id}
                            row={row}
                        />
                    )}
                />
            ) : (
                <EmptyState
                    title="Каналы не найдены"
                    description="По выбранным условиям фильтрации нет подходящих каналов. Попробуйте изменить фильтры."
                />
            )}
        </OverviewPageLayout>
    );
}

export default memo(ChannelsOverview);
