/**
 * Интерфейс опции выпадающего списка фильтра.
 */
export interface IFilterOption {
    readonly value: string;
    readonly label: string;
}

/**
 * Тип элемента управления для фильтра.
 */
export type FilterControlType = 'search' | 'select';

/**
 * Базовый интерфейс критерия фильтрации (Стратегия / Strategy Pattern).
 */
export interface IFilterCriteria<TItem, TValue = any> {
    readonly id: string;
    readonly label: string;
    readonly controlType: FilterControlType;
    readonly defaultValue: TValue;
    readonly options?: readonly IFilterOption[];
    readonly placeholder?: string;

    /**
     * Проверяет, удовлетворяет ли элемент заданному значению фильтра.
     */
    isMatch(item: TItem, value: TValue): boolean;

    /**
     * Проверяет, считается ли фильтр активным (отличающимся от значения по умолчанию).
     */
    isActive(value: TValue): boolean;
}

/**
 * Описание фильтра для отображения в UI-контролах (Popover/Toolbar).
 */
export interface IFilterDescriptor {
    readonly id: string;
    readonly label: string;
    readonly controlType: FilterControlType;
    readonly options?: readonly IFilterOption[];
    readonly placeholder?: string;
}
