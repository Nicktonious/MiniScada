import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../../utils/cn';
import styles from './Input.module.css';

export type InputSize = 'sm' | 'md';

export interface IInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
    readonly inputSize?: InputSize;
    readonly hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, IInputProps>(function Input(
    { inputSize = 'md', hasError = false, className, ...rest },
    ref,
) {
    return (
        <input
            ref={ref}
            className={cn(
                styles.input,
                inputSize === 'sm' ? styles.sizeSm : styles.sizeMd,
                hasError && styles.error,
                className,
            )}
            {...rest}
        />
    );
});

export interface ISearchInputProps extends IInputProps {
    readonly showSearchIcon?: boolean;
    readonly onClear?: () => void;
}

export const SearchInput = forwardRef<HTMLInputElement, ISearchInputProps>(function SearchInput(
    { showSearchIcon = false, onClear, className, ...rest },
    ref,
) {
    const hasValue = Boolean(rest.value);

    return (
        <div className={styles.searchWrapper}>
            {showSearchIcon && (
                <span
                    className={styles.searchIcon}
                    aria-hidden="true"
                >
                    🔍
                </span>
            )}
            <Input
                ref={ref}
                type="search"
                className={cn(showSearchIcon && styles.searchInputWithIcon, className)}
                {...rest}
            />
            {onClear && hasValue && (
                <button
                    type="button"
                    className={styles.clearBtn}
                    onClick={onClear}
                    aria-label="Очистить поиск"
                    tabIndex={-1}
                >
                    ✕
                </button>
            )}
        </div>
    );
});
