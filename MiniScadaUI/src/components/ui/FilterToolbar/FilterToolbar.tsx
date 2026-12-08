import {
    memo,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { cn } from '../../../utils/cn';
import { Button } from '../Button/Button';
import { FormField } from '../FormField/FormField';
import { SearchInput } from '../Input/Input';
import { Select } from '../Select/Select';
import type { IFilterDescriptor } from '../../../utils/filtering/types';
import styles from './FilterToolbar.module.css';

export interface IFilterToolbarSearchProps {
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly placeholder?: string;
    readonly onClear?: () => void;
    readonly disabled?: boolean;
}

export interface IFilterToolbarProps {
    /** Параметры строки поиска */
    readonly search?: IFilterToolbarSearchProps;
    /** Количество активных расширенных фильтров */
    readonly activeFiltersCount?: number;
    /** Имеются ли активные фильтры или введенный поиск */
    readonly hasActiveFilters?: boolean;
    /** Коллбек сброса фильтров */
    readonly onReset?: () => void;
    /** Подпись кнопки сброса */
    readonly resetLabel?: string;
    /** Правый слот (например, SegmentedControl режимов сетки/графа) */
    readonly extraSlot?: ReactNode;
    /** Дескрипторы для автоматического рендеринга полей фильтра */
    readonly descriptors?: readonly IFilterDescriptor[];
    /** Значения фильтров для автоматического рендеринга */
    readonly filterValues?: Readonly<Record<string, any>>;
    /** Коллбек изменения значения фильтра */
    readonly onFilterChange?: (id: string, value: any) => void;
    /** Пользовательское содержимое выпадающего окна фильтров */
    readonly children?: ReactNode;
    readonly className?: string;
}

/**
 * Унифицированный компактный тулбар фильтрации в стиле e-commerce:
 * - Поисковая строка слева
 * - Кнопка «Фильтры» с бейджем активных параметров и выпадающей Popover-панелью
 * - Правый слот для переключателей режимов (SegmentedControl)
 */
export function FilterToolbar({
    search,
    activeFiltersCount = 0,
    hasActiveFilters = false,
    onReset,
    resetLabel = 'Сбросить все',
    extraSlot,
    descriptors,
    filterValues = {},
    onFilterChange,
    children,
    className,
}: IFilterToolbarProps) {
    const [isOpen, setIsOpen] = useState(false);
    const popoverRef = useRef<HTMLDivElement | null>(null);
    const triggerRef = useRef<HTMLButtonElement | null>(null);

    // Закрытие при клике вне панели или по нажатию клавиши Escape
    useEffect(() => {
        if (!isOpen) return;

        const handleOutsideClick = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                popoverRef.current &&
                !popoverRef.current.contains(target) &&
                triggerRef.current &&
                !triggerRef.current.contains(target)
            ) {
                setIsOpen(false);
            }
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleEscape);

        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isOpen]);

    const hasSelectCriteria = Boolean(
        (descriptors && descriptors.filter((d) => d.controlType === 'select').length > 0) || children,
    );

    return (
        <div className={cn(styles.toolbarContainer, className)}>
            <div className={styles.leftControls}>
                {search && (
                    <div className={styles.searchWrapper}>
                        <SearchInput
                            placeholder={search.placeholder ?? 'Поиск…'}
                            value={search.value}
                            onChange={(e) => search.onChange(e.target.value)}
                            onClear={search.onClear ?? (() => search.onChange(''))}
                            disabled={search.disabled}
                            showSearchIcon
                        />
                    </div>
                )}

                {hasSelectCriteria && (
                    <div className={styles.filterAnchor}>
                        <button
                            ref={triggerRef}
                            type="button"
                            className={cn(
                                styles.filterTrigger,
                                activeFiltersCount > 0 && styles.filterTriggerActive,
                            )}
                            onClick={() => setIsOpen((prev) => !prev)}
                            aria-expanded={isOpen}
                            aria-haspopup="dialog"
                            title="Открыть параметры фильтрации"
                        >
                            <span
                                className={styles.filterIcon}
                                aria-hidden="true"
                            >
                                ⚙
                            </span>
                            <span>Фильтры</span>
                            {activeFiltersCount > 0 && (
                                <span className={styles.badge}>{activeFiltersCount}</span>
                            )}
                            <span
                                className={styles.chevron}
                                aria-hidden="true"
                            >
                                {isOpen ? '▲' : '▼'}
                            </span>
                        </button>

                        {isOpen && (
                            <div
                                ref={popoverRef}
                                className={styles.popover}
                                role="dialog"
                                aria-label="Параметры фильтрации"
                            >
                                <div className={styles.popoverHeader}>
                                    <h4 className={styles.popoverTitle}>Параметры фильтрации</h4>
                                    <button
                                        type="button"
                                        className={styles.closeBtn}
                                        onClick={() => setIsOpen(false)}
                                        aria-label="Закрыть фильтры"
                                    >
                                        ✕
                                    </button>
                                </div>

                                <div className={styles.popoverBody}>
                                    {descriptors && descriptors.length > 0 && onFilterChange ? (
                                        descriptors
                                            .filter((d) => d.controlType === 'select')
                                            .map((desc) => (
                                                <FormField
                                                    key={desc.id}
                                                    label={desc.label}
                                                >
                                                    <Select
                                                        value={filterValues[desc.id] ?? ''}
                                                        onChange={(e) => onFilterChange(desc.id, e.target.value)}
                                                        options={desc.options}
                                                        selectSize="sm"
                                                    />
                                                </FormField>
                                            ))
                                    ) : (
                                        children
                                    )}
                                </div>

                                <div className={styles.popoverFooter}>
                                    {hasActiveFilters && onReset ? (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={onReset}
                                        >
                                            {resetLabel}
                                        </Button>
                                    ) : (
                                        <div />
                                    )}
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={() => setIsOpen(false)}
                                    >
                                        Готово
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {extraSlot && <div className={styles.rightControls}>{extraSlot}</div>}
        </div>
    );
}

export default memo(FilterToolbar);
