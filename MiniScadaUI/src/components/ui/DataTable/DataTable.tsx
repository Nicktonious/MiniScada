import { flexRender, type Row, type Table } from '@tanstack/react-table';
import { type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './DataTable.module.css';

export interface DataTableProps<TData> {
    readonly table: Table<TData>;
    readonly ariaLabel?: string;
    readonly renderRow?: (row: Row<TData>) => ReactNode;
    readonly renderGroupHeader?: (row: Row<TData>) => ReactNode;
    readonly className?: string;
    readonly tableClassName?: string;
}

/**
 * Унифицированный компонент рендеринга таблиц на базе @tanstack/react-table.
 */
export function DataTable<TData>({
    table,
    ariaLabel = 'Таблица данных',
    renderRow,
    renderGroupHeader,
    className,
    tableClassName,
}: DataTableProps<TData>) {
    const rows = table.getRowModel().rows;

    return (
        <div className={cn(styles.tableCard, className)}>
            <div className={styles.tableScroll}>
                <table
                    className={cn(styles.table, tableClassName)}
                    aria-label={ariaLabel}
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
                    {rows.map((row) => {
                        if (row.getIsGrouped() && renderGroupHeader) {
                            return renderGroupHeader(row);
                        }
                        if (renderRow) {
                            return renderRow(row);
                        }
                        return (
                            <tr
                                key={row.id}
                                className={styles.row}
                            >
                                {row.getVisibleCells().map((cell) => (
                                    <td key={cell.id}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </td>
                                ))}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    </div>
    );
}

export default DataTable;
