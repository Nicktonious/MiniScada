import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '../../../utils/cn';
import styles from './Select.module.css';

export type SelectSize = 'sm' | 'md';

export interface ISelectOption {
    readonly value: string | number;
    readonly label: string;
}

export interface ISelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
    readonly selectSize?: SelectSize;
    readonly hasError?: boolean;
    readonly options?: readonly ISelectOption[];
}

export const Select = forwardRef<HTMLSelectElement, ISelectProps>(function Select(
    { selectSize = 'md', hasError = false, options, children, className, ...rest },
    ref,
) {
    return (
        <div className={styles.selectWrapper}>
            <select
                ref={ref}
                className={cn(
                    styles.select,
                    selectSize === 'sm' ? styles.sizeSm : styles.sizeMd,
                    hasError && styles.error,
                    className,
                )}
                {...rest}
            >
                {options
                    ? options.map((opt) => (
                          <option
                              key={opt.value}
                              value={opt.value}
                          >
                              {opt.label}
                          </option>
                      ))
                    : children}
            </select>
            <span
                className={styles.chevron}
                aria-hidden="true"
            >
                ▼
            </span>
        </div>
    );
});
