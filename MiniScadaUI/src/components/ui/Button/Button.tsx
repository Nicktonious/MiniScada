import { memo, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md';

export interface IButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    readonly variant?: ButtonVariant;
    readonly size?: ButtonSize;
    readonly children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary: styles.variantPrimary,
    secondary: styles.variantSecondary,
    danger: styles.variantDanger,
    ghost: styles.variantGhost,
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
    sm: styles.sizeSm,
    md: styles.sizeMd,
};

/**
 * Атомарная кнопка интерфейса MiniScada с поддержкой вариантов оформления и размеров.
 */
export function Button({
    variant = 'secondary',
    size = 'md',
    type = 'button',
    className,
    children,
    ...rest
}: IButtonProps) {
    return (
        <button
            type={type}
            className={cn(styles.btn, SIZE_CLASSES[size], VARIANT_CLASSES[variant], className)}
            {...rest}
        >
            {children}
        </button>
    );
}

export default memo(Button);
