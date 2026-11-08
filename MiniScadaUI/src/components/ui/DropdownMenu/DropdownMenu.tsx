import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './DropdownMenu.module.css';

export interface IDropdownMenuItem {
    readonly id?: string;
    readonly label: ReactNode;
    readonly onClick: () => void;
    readonly variant?: 'default' | 'danger';
    readonly disabled?: boolean;
    readonly dividerBefore?: boolean;
}

export interface IDropdownMenuProps {
    readonly trigger: (props: {
        readonly isOpen: boolean;
        readonly toggle: () => void;
    }) => ReactNode;
    readonly items: readonly IDropdownMenuItem[];
    readonly align?: 'left' | 'right';
    readonly ariaLabel?: string;
    readonly className?: string;
}

export function DropdownMenu({
    trigger,
    items,
    align = 'right',
    ariaLabel,
    className,
}: IDropdownMenuProps) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);

    const toggle = () => setIsOpen((prev) => !prev);
    const close = () => setIsOpen(false);

    useEffect(() => {
        if (!isOpen) return;

        const handleOutsideClick = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                close();
            }
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                close();
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isOpen]);

    return (
        <div
            ref={containerRef}
            className={cn(styles.dropdownContainer, className)}
        >
            {trigger({ isOpen, toggle })}

            {isOpen && (
                <div
                    role="menu"
                    aria-label={ariaLabel}
                    className={cn(styles.dropdownMenu, align === 'left' && styles.dropdownMenuLeft)}
                    onClick={(e) => e.stopPropagation()}
                >
                    {items.map((item, idx) => (
                        <div key={item.id ?? (typeof item.label === 'string' ? item.label : idx)}>
                            {item.dividerBefore && <div className={styles.menuDivider} />}
                            <button
                                type="button"
                                role="menuitem"
                                disabled={item.disabled}
                                className={cn(
                                    styles.dropdownItem,
                                    item.variant === 'danger' && styles.dropdownItemDanger,
                                )}
                                onClick={() => {
                                    close();
                                    item.onClick();
                                }}
                            >
                                {item.label}
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default memo(DropdownMenu);
