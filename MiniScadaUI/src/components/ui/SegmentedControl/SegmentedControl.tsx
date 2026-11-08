import { memo, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './SegmentedControl.module.css';

export interface ISegmentedOption<T extends string = string> {
    readonly id: T;
    readonly label: ReactNode;
    readonly disabled?: boolean;
}

export interface ISegmentedControlProps<T extends string = string> {
    readonly options: readonly ISegmentedOption<T>[];
    readonly value: T;
    readonly onChange: (value: T) => void;
    readonly className?: string;
    readonly ariaLabel?: string;
}

export function SegmentedControl<T extends string = string>({
    options,
    value,
    onChange,
    className,
    ariaLabel,
}: ISegmentedControlProps<T>) {
    return (
        <div
            role="tablist"
            aria-label={ariaLabel}
            className={cn(styles.controlGroup, className)}
        >
            {options.map((option) => {
                const isActive = option.id === value;
                return (
                    <button
                        key={option.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        disabled={option.disabled}
                        className={cn(styles.segmentBtn, isActive && styles.segmentBtnActive)}
                        onClick={() => onChange(option.id)}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

export default memo(SegmentedControl) as typeof SegmentedControl;
