import { memo } from 'react';
import { flexRender, type Row } from '@tanstack/react-table';
import {
    formatGroupTitle,
    useChannelsTable,
    type IFlattenedChannelItem,
} from '../hooks/useChannelsTable';
import { OverviewPageLayout } from '../../../components/layout';
import { EmptyState, FilterToolbar, PageHeader, DataTable, SummaryHUD } from '../../../components/ui';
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
    return (
        <tr className={styles.row}>
            {row.getVisibleCells().map((cell) => (
                <td
                    key={cell.id}
                    className={styles.cell}
                >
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
    const { table, tableRows, summaryMetrics, filterToolbarProps, totalChannelsCount, hasActiveFilters } =
        useChannelsTable();
    const columnsCount = table.getVisibleLeafColumns().length;

    return (
        <OverviewPageLayout
            className={className}
            header={
                <PageHeader
                    title="Каналы"
                    subtitle="Сводный реестр каналов ввода-вывода всех источников с фильтрацией и группировкой"
                />
            }
            summary={<SummaryHUD metrics={summaryMetrics} />}
            filterBar={<FilterToolbar {...filterToolbarProps} />}
        >
            {tableRows.length > 0 ? (
                <DataTable
                    table={table}
                    ariaLabel="Таблица каналов ввода-вывода"
                    renderGroupHeader={(row) => (
                        <ChannelGroupHeaderRow
                            key={row.id}
                            row={row}
                            colSpan={columnsCount}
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
                    title={
                        totalChannelsCount > 0 && hasActiveFilters
                            ? 'Нет каналов, соответствующих заданным фильтрам'
                            : 'Каналы не настроены'
                    }
                    description={
                        totalChannelsCount > 0 && hasActiveFilters
                            ? 'Попробуйте изменить поисковый запрос или сбросить фильтры источников и типов.'
                            : 'Подключите и настройте Modbus-устройства во вкладке «Устройства».'
                    }
                />
            )}
        </OverviewPageLayout>
    );
}

export default memo(ChannelsOverview);
