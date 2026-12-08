import { useCallback, useMemo, useState } from 'react';
import type { FilterEngine } from './FilterEngine.ts';
import type { IFilterCriteria, IFilterDescriptor } from './types.ts';

export interface IUseFilterEngineOptions<TItem> {
    readonly engine: FilterEngine<TItem>;
    readonly items: readonly TItem[];
    readonly initialValues?: Readonly<Record<string, any>>;
}

export interface IUseFilterEngineResult<TItem> {
    /** Отфильтрованный массив элементов */
    readonly filteredItems: readonly TItem[];
    /** Значения всех активных фильтров */
    readonly filterValues: Readonly<Record<string, any>>;
    /** Текущее значение поискового запроса */
    readonly searchQuery: string;
    /** Установка поискового запроса */
    readonly setSearchQuery: (query: string) => void;
    /** Установка значения произвольного фильтра по его ID */
    readonly setFilterValue: (id: string, value: any) => void;
    /** Количество активных расширенных фильтров (для бейджа на кнопке «Фильтры») */
    readonly activeFiltersCount: number;
    /** Есть ли хотя бы один активный фильтр или непустой поиск */
    readonly hasActiveFilters: boolean;
    /** Сброс всех фильтров и поиска к значениям по умолчанию */
    readonly resetFilters: () => void;
    /** Дескрипторы для построения интерфейса */
    readonly descriptors: readonly IFilterDescriptor[];
    /** Список расширенных критериев для панели фильтрации */
    readonly nonSearchCriteria: readonly IFilterCriteria<TItem, any>[];
    /** Критерий текстового поиска */
    readonly searchCriteria?: IFilterCriteria<TItem, string>;
}

/**
 * Реактивный React-хук привязки обобщенного ООП-движка фильтрации (FilterEngine)
 * к коллекции данных и состоянию рендера.
 */
export function useFilterEngine<TItem>({
    engine,
    items,
    initialValues,
}: IUseFilterEngineOptions<TItem>): IUseFilterEngineResult<TItem> {
    const [filterValues, setFilterValues] = useState<Record<string, any>>(() => ({
        ...engine.getDefaultValues(),
        ...(initialValues || {}),
    }));

    const searchCriteria = useMemo(() => engine.getSearchCriteria(), [engine]);
    const searchId = searchCriteria?.id ?? 'search';

    const searchQuery = String(filterValues[searchId] ?? '');

    const setFilterValue = useCallback((id: string, value: any) => {
        setFilterValues((prev) => ({
            ...prev,
            [id]: value,
        }));
    }, []);

    const setSearchQuery = useCallback(
        (query: string) => {
            setFilterValue(searchId, query);
        },
        [searchId, setFilterValue],
    );

    const resetFilters = useCallback(() => {
        setFilterValues(engine.getDefaultValues());
    }, [engine]);

    const filteredItems = useMemo(
        () => engine.apply(items, filterValues),
        [engine, items, filterValues],
    );

    const activeFiltersCount = useMemo(
        () => engine.getActiveNonSearchCount(filterValues),
        [engine, filterValues],
    );

    const totalActiveCount = useMemo(
        () => engine.getTotalActiveCount(filterValues),
        [engine, filterValues],
    );

    const hasActiveFilters = totalActiveCount > 0;

    const descriptors = useMemo(() => engine.getDescriptors(), [engine]);
    const nonSearchCriteria = useMemo(() => engine.getNonSearchCriteriaList(), [engine]);

    return {
        filteredItems,
        filterValues,
        searchQuery,
        setSearchQuery,
        setFilterValue,
        activeFiltersCount,
        hasActiveFilters,
        resetFilters,
        descriptors,
        nonSearchCriteria,
        searchCriteria,
    };
}
