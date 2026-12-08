import { FILTER_ALL } from '../../constants/filters.ts';
import type { IFilterCriteria, IFilterOption } from './types.ts';

/**
 * Критерий текстового регистронезависимого поиска по нескольким строковым полям объекта.
 */
export class TextSearchCriteria<TItem> implements IFilterCriteria<TItem, string> {
    readonly controlType = 'search' as const;
    readonly defaultValue = '';
    readonly id: string;
    readonly label: string;
    readonly getSearchableFields: (item: TItem) => readonly (string | number | null | undefined)[];
    readonly placeholder: string;

    constructor(
        id: string,
        label: string,
        getSearchableFields: (item: TItem) => readonly (string | number | null | undefined)[],
        placeholder: string = 'Поиск…',
    ) {
        this.id = id;
        this.label = label;
        this.getSearchableFields = getSearchableFields;
        this.placeholder = placeholder;
    }

    isMatch(item: TItem, value: string): boolean {
        const query = (value ?? '').trim().toLowerCase();
        if (!query) return true;

        const fields = this.getSearchableFields(item);
        for (const field of fields) {
            if (field !== null && field !== undefined) {
                if (String(field).toLowerCase().includes(query)) {
                    return true;
                }
            }
        }
        return false;
    }

    isActive(value: string): boolean {
        return (value ?? '').trim().length > 0;
    }
}

/**
 * Критерий фильтрации по дискретным опциям выпадающего списка (Select).
 */
export class SelectCriteria<TItem, TValue extends string = string>
    implements IFilterCriteria<TItem, TValue>
{
    readonly controlType = 'select' as const;
    readonly id: string;
    readonly label: string;
    readonly options: readonly IFilterOption[];
    readonly getFieldValue: (item: TItem) => TValue;
    readonly defaultValue: TValue;

    constructor(
        id: string,
        label: string,
        options: readonly IFilterOption[],
        getFieldValue: (item: TItem) => TValue,
        defaultValue: TValue = FILTER_ALL as TValue,
    ) {
        this.id = id;
        this.label = label;
        this.options = options;
        this.getFieldValue = getFieldValue;
        this.defaultValue = defaultValue;
    }

    isMatch(item: TItem, value: TValue): boolean {
        if (!value || value === this.defaultValue) {
            return true;
        }
        return this.getFieldValue(item) === value;
    }

    isActive(value: TValue): boolean {
        return Boolean(value && value !== this.defaultValue);
    }
}

/**
 * Критерий фильтрации с пользовательской функцией предиката (для сложных составных условий).
 */
export class CustomPredicateCriteria<TItem, TValue = any>
    implements IFilterCriteria<TItem, TValue>
{
    readonly id: string;
    readonly label: string;
    readonly controlType: 'select' | 'search';
    readonly defaultValue: TValue;
    private readonly predicateFn: (item: TItem, value: TValue) => boolean;
    readonly options?: readonly IFilterOption[];
    readonly placeholder?: string;

    constructor(
        id: string,
        label: string,
        controlType: 'select' | 'search',
        defaultValue: TValue,
        predicateFn: (item: TItem, value: TValue) => boolean,
        options?: readonly IFilterOption[],
        placeholder?: string,
    ) {
        this.id = id;
        this.label = label;
        this.controlType = controlType;
        this.defaultValue = defaultValue;
        this.predicateFn = predicateFn;
        this.options = options;
        this.placeholder = placeholder;
    }

    isMatch(item: TItem, value: TValue): boolean {
        if (!this.isActive(value)) {
            return true;
        }
        return this.predicateFn(item, value);
    }

    isActive(value: TValue): boolean {
        if (value === this.defaultValue) return false;
        if (typeof value === 'string') return value.trim().length > 0 && value !== FILTER_ALL;
        return value !== undefined && value !== null;
    }
}
