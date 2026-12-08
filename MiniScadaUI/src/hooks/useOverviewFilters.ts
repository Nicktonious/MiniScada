import { useCallback, useMemo, useState } from 'react';
import { FILTER_ALL } from '../constants/filters';

export interface IUseOverviewFiltersOptions<TFilters extends Record<string, string>> {
    readonly initialFilters: TFilters;
    readonly initialSearch?: string;
}

export interface IUseOverviewFiltersResult<TFilters extends Record<string, string>> {
    readonly searchQuery: string;
    readonly setSearchQuery: (query: string) => void;
    readonly filters: TFilters;
    readonly setFilter: <K extends keyof TFilters>(key: K, value: TFilters[K]) => void;
    readonly hasActiveFilters: boolean;
    readonly handleResetFilters: () => void;
}

/**
 * Унифицированный хук управления состоянием текстового поиска и фильтрации для обзорных экранов SCADA.
 */
export function useOverviewFilters<TFilters extends Record<string, string>>({
    initialFilters,
    initialSearch = '',
}: IUseOverviewFiltersOptions<TFilters>): IUseOverviewFiltersResult<TFilters> {
    const [searchQuery, setSearchQuery] = useState(initialSearch);
    const [filters, setFilters] = useState<TFilters>(initialFilters);

    const hasActiveFilters = useMemo(() => {
        const hasSearch = searchQuery.trim().length > 0;
        const hasCustomFilter = Object.entries(filters).some(
            ([key, val]) => val !== initialFilters[key] && val !== FILTER_ALL,
        );
        return hasSearch || hasCustomFilter;
    }, [searchQuery, filters, initialFilters]);

    const setFilter = useCallback(<K extends keyof TFilters>(key: K, value: TFilters[K]) => {
        setFilters((prev) => ({
            ...prev,
            [key]: value,
        }));
    }, []);

    const handleResetFilters = useCallback(() => {
        setSearchQuery('');
        setFilters(initialFilters);
    }, [initialFilters]);

    return {
        searchQuery,
        setSearchQuery,
        filters,
        setFilter,
        hasActiveFilters,
        handleResetFilters,
    };
}
