import { memo, useEffect, useRef, useState } from 'react';
import { cn } from '../../utils/cn';
import styles from './KebabMenu.module.css';

export interface IKebabMenuItem {
    readonly label: string;
    readonly onClick: () => void;
    readonly variant?: 'default' | 'danger' | 'success';
    readonly dividerBefore?: boolean;
}

export interface IKebabMenuProps {
    readonly ariaLabel: string;
    readonly items: readonly IKebabMenuItem[];
}

/**
 * Универсальное выпадающее меню «вертикальное троеточие» (⋮) для строк таблиц и карточек.
 * Самостоятельно управляет открытием/закрытием по клику вне меню и нажатию клавиши Escape.
 */
function KebabMenu({ ariaLabel, items }: IKebabMenuProps) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isOpen) return;

        const handleOutsideClick = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        document.addEventListener('click', handleOutsideClick);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('click', handleOutsideClick);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isOpen]);

    return (
        <div
            ref={containerRef}
            className={styles.menuContainer}
            onClick={(e) => e.stopPropagation()}
        >
            <button
                type="button"
                className={cn(styles.kebabBtn, isOpen && styles.kebabBtnActive)}
                aria-label={ariaLabel}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                onClick={() => setIsOpen((prev) => !prev)}
            >
                ⋮
            </button>

            {isOpen && (
                <div
                    className={styles.dropdownMenu}
                    role="menu"
                    aria-label={ariaLabel}
                >
                    {items.map((item) => (
                        <div key={item.label}>
                            {item.dividerBefore && <div className={styles.menuDivider} />}
                            <button
                                type="button"
                                role="menuitem"
                                className={cn(
                                    styles.menuItem,
                                    item.variant === 'danger' && styles.menuItemDanger,
                                    item.variant === 'success' && styles.menuItemSuccess,
                                )}
                                onClick={() => {
                                    setIsOpen(false);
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

export default memo(KebabMenu);
