import type { IFilterCriteria, IFilterDescriptor } from './types.ts';

/**
 * Обобщенный движок фильтрации (Pipeline / Engine).
 * Управляет коллекцией критериев фильтрации, вычислением активных фильтров
 * и применением цепочки предикатов к произвольным коллекциям данных.
 */
export class FilterEngine<TItem> {
    private readonly criteriaList: IFilterCriteria<TItem, any>[] = [];
    private readonly criteriaById = new Map<string, IFilterCriteria<TItem, any>>();

    constructor(initialCriteria: readonly IFilterCriteria<TItem, any>[] = []) {
        for (const criteria of initialCriteria) {
            this.register(criteria);
        }
    }

    /**
     * Регистрирует новый критерий фильтрации в конвейере.
     */
    register(criteria: IFilterCriteria<TItem, any>): this {
        if (this.criteriaById.has(criteria.id)) {
            throw new Error(`Критерий фильтрации с ID «${criteria.id}» уже зарегистрирован`);
        }
        this.criteriaList.push(criteria);
        this.criteriaById.set(criteria.id, criteria);
        return this;
    }

    /**
     * Применяет все зарегистрированные критерии фильтрации к коллекции элементов.
     */
    apply(
        items: readonly TItem[],
        values: Readonly<Record<string, any>>,
    ): readonly TItem[] {
        if (!items || items.length === 0) {
            return [];
        }

        // Фильтруем только активные критерии
        const activeCriteriaWithValues = this.criteriaList
            .map((criteria) => ({
                criteria,
                val: values[criteria.id] !== undefined ? values[criteria.id] : criteria.defaultValue,
            }))
            .filter(({ criteria, val }) => criteria.isActive(val));

        if (activeCriteriaWithValues.length === 0) {
            return items;
        }

        return items.filter((item) =>
            activeCriteriaWithValues.every(({ criteria, val }) => criteria.isMatch(item, val)),
        );
    }

    /**
     * Возвращает количество активных фильтров (исключая текстовый поиск).
     */
    getActiveNonSearchCount(values: Readonly<Record<string, any>>): number {
        return this.criteriaList.filter((c) => {
            if (c.controlType === 'search') return false;
            const val = values[c.id] !== undefined ? values[c.id] : c.defaultValue;
            return c.isActive(val);
        }).length;
    }

    /**
     * Возвращает true, если хотя бы один фильтр (включая текстовый поиск) активен.
     */
    hasActiveFilters(values: Readonly<Record<string, any>>): boolean {
        return this.getTotalActiveCount(values) > 0;
    }

    /**
     * Возвращает общее количество активных критериев (включая поиск).
     */
    getTotalActiveCount(values: Readonly<Record<string, any>>): number {
        return this.criteriaList.filter((c) => {
            const val = values[c.id] !== undefined ? values[c.id] : c.defaultValue;
            return c.isActive(val);
        }).length;
    }

    /**
     * Формирует словарь начальных значений по умолчанию для всех зарегистрированных критериев.
     */
    getDefaultValues(): Record<string, any> {
        const defaults: Record<string, any> = {};
        for (const criteria of this.criteriaList) {
            defaults[criteria.id] = criteria.defaultValue;
        }
        return defaults;
    }

    /**
     * Возвращает список дескрипторов для автоматического построения UI формы фильтров.
     */
    getDescriptors(): readonly IFilterDescriptor[] {
        return this.criteriaList.map((c) => ({
            id: c.id,
            label: c.label,
            controlType: c.controlType,
            options: c.options,
            placeholder: c.placeholder,
        }));
    }

    /**
     * Возвращает текстовый критерий поиска, если он зарегистрирован в конвейере.
     */
    getSearchCriteria(): IFilterCriteria<TItem, string> | undefined {
        return this.criteriaList.find((c) => c.controlType === 'search');
    }

    /**
     * Возвращает список критериев выпадающих списков (для Popover/Sidebar панели).
     */
    getNonSearchCriteriaList(): readonly IFilterCriteria<TItem, any>[] {
        return this.criteriaList.filter((c) => c.controlType !== 'search');
    }
}
