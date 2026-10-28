import { useCallback, useMemo, useState } from 'react';

export interface IUseBatchSelectionResult {
    /** Множество выбранных ID (включая возможные устаревшие до фильтрации) */
    readonly selectedIds: ReadonlySet<string>;
    /** Отфильтрованный массив актуальных выбранных ID, присутствующих в текущем списке */
    readonly validSelectedIds: readonly string[];
    /** Выбраны ли абсолютно все элементы текущего списка */
    readonly allSelected: boolean;
    /** Переключить выбор одного элемента по его ID */
    readonly toggleSelect: (id: string) => void;
    /** Выбрать все элементы или снять выделение со всех */
    readonly toggleSelectAll: () => void;
    /** Очистить выделение */
    readonly clearSelection: () => void;
}

/**
 * Переиспользуемый хук управления пакетным выделением элементов по списку доступных ID.
 */
export function useBatchSelection(availableIds: readonly string[]): IUseBatchSelectionResult {
    const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());

    const validSelectedIds = useMemo(
        () => availableIds.filter((id) => selectedIds.has(id)),
        [availableIds, selectedIds],
    );

    const allSelected =
        availableIds.length > 0 && validSelectedIds.length === availableIds.length;

    const toggleSelect = useCallback((id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    }, []);

    const toggleSelectAll = useCallback(() => {
        if (allSelected) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(availableIds));
        }
    }, [allSelected, availableIds]);

    const clearSelection = useCallback(() => {
        setSelectedIds(new Set());
    }, []);

    return {
        selectedIds,
        validSelectedIds,
        allSelected,
        toggleSelect,
        toggleSelectAll,
        clearSelection,
    };
}
