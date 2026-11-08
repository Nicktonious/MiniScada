import type { ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { SearchInput } from '../Input/Input';
import { Select, type ISelectOption } from '../Select/Select';
import styles from './FilterBar.module.css';

export interface IFilterSelectConfig<T extends string = string> {
    readonly id: string;
    readonly label: string;
    readonly value: T;
    readonly options: readonly ISelectOption[];
    readonly onChange: (value: T) => void;
    readonly disabled?: boolean;
    readonly ariaLabel?: string;
}

export interface IFilterSearchConfig {
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly placeholder?: string;
    readonly label?: string;
    readonly onClear?: () => void;
    readonly disabled?: boolean;
}

export interface IFilterBarProps {
    readonly search?: IFilterSearchConfig;
    readonly filters?: readonly IFilterSelectConfig[];
    readonly extraControls?: ReactNode;
    readonly onReset?: () => void;
    readonly hasActiveFilters?: boolean;
    readonly resetLabel?: string;
    readonly className?: string;
    readonly 'aria-label'?: string;
}

/**
 * Универсальная декларативная панель поиска, фильтрации и группировки.
 * Объединяет SearchInput, наборы выпадающих списков Select, FormField и кнопку сброса.
 */
export function FilterBar({
    search,
    filters = [],
    extraControls,
    onReset,
    hasActiveFilters = false,
    resetLabel = 'Сбросить фильтры',
    className,
    'aria-label': ariaLabel = 'Панель фильтрации и группировки',
}: IFilterBarProps) {
    const showFooter = Boolean(hasActiveFilters && onReset) || Boolean(extraControls);

    return (
        <section
            className={cn(styles.filterBar, className)}
            aria-label={ariaLabel}
        >
            <div className={styles.grid}>
                {search && (
                    <FormField
                        label={search.label ?? 'Поиск'}
                        className={styles.searchField}
                    >
                        <SearchInput
                            placeholder={search.placeholder ?? 'Найти…'}
                            value={search.value}
                            onChange={(e) => search.onChange(e.target.value)}
                            onClear={search.onClear ?? (() => search.onChange(''))}
                            disabled={search.disabled}
                            showSearchIcon
                        />
                    </FormField>
                )}

                {filters.map((filter) => (
                    <FormField
                        key={filter.id}
                        label={filter.label}
                    >
                        <Select
                            value={filter.value}
                            onChange={(e) => filter.onChange(e.target.value as unknown as (typeof filter)['value'])}
                            options={filter.options}
                            disabled={filter.disabled}
                            aria-label={filter.ariaLabel ?? filter.label}
                        />
                    </FormField>
                ))}
            </div>

            {showFooter && (
                <div className={styles.footer}>
                    <div className={styles.footerLeft}>{extraControls}</div>
                    <div className={styles.footerRight}>
                        {hasActiveFilters && onReset && (
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={onReset}
                                title="Сбросить все выбранные фильтры"
                            >
                                {resetLabel}
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}

export default FilterBar;
