import { memo, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './FormField.module.css';

export interface IFormFieldProps {
    readonly label: ReactNode;
    readonly htmlFor?: string;
    readonly fullWidth?: boolean;
    readonly helperText?: ReactNode;
    readonly className?: string;
    readonly children: ReactNode;
}

/**
 * Переиспользуемая обертка поля формы (`<label>` с верхней подписью и вложенным инпутом/селектом).
 */
export function FormField({
    label,
    htmlFor,
    fullWidth = false,
    helperText,
    className,
    children,
}: IFormFieldProps) {
    return (
        <label
            htmlFor={htmlFor}
            className={cn(styles.fieldGroup, fullWidth && styles.fieldFull, className)}
        >
            <span className={styles.fieldLabel}>{label}</span>
            {children}
            {helperText && <span className={styles.helperText}>{helperText}</span>}
        </label>
    );
}

export default memo(FormField);
