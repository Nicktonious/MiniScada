import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './Checkbox.module.css';

export interface ICheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
    readonly label?: ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, ICheckboxProps>(function Checkbox(
    { label, disabled, className, id, ...rest },
    ref,
) {
    return (
        <label
            htmlFor={id}
            className={cn(
                styles.checkboxLabel,
                disabled && styles.checkboxLabelDisabled,
                className,
            )}
        >
            <input
                ref={ref}
                id={id}
                type="checkbox"
                disabled={disabled}
                className={styles.checkboxInput}
                {...rest}
            />
            {label && <span className={styles.labelText}>{label}</span>}
        </label>
    );
});
