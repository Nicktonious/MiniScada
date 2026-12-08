import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { Button } from '../Button/Button';
import styles from './ModalDialog.module.css';

export interface IModalFooterProps {
    readonly onCancel?: () => void;
    readonly cancelLabel?: string;
    readonly submitLabel?: string;
    readonly submittingLabel?: string;
    readonly isSubmitting?: boolean;
    readonly isSubmitDisabled?: boolean;
    readonly extraActions?: ReactNode;
    readonly className?: string;
}

/**
 * Унифицированный подвал модального окна с кнопками действий (Отмена / Подтвердить).
 */
export function ModalFooter({
    onCancel,
    cancelLabel = 'Отмена',
    submitLabel = 'Сохранить',
    submittingLabel = 'Сохранение…',
    isSubmitting = false,
    isSubmitDisabled = false,
    extraActions,
    className,
}: IModalFooterProps) {
    return (
        <div className={cn(styles.modalFooter, className)}>
            {extraActions && <div className={styles.footerExtra}>{extraActions}</div>}
            <div className={styles.footerButtons}>
                {onCancel && (
                    <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        disabled={isSubmitting}
                        onClick={onCancel}
                    >
                        {cancelLabel}
                    </Button>
                )}
                <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={isSubmitting || isSubmitDisabled}
                >
                    {isSubmitting ? submittingLabel : submitLabel}
                </Button>
            </div>
        </div>
    );
}

export interface IModalDialogProps {
    /** Открыто ли модальное окно */
    readonly isOpen: boolean;
    /** Заголовок в верхней панели модального окна */
    readonly title: ReactNode;
    /** Обработчик закрытия модального окна */
    readonly onClose: () => void;
    /** Содержимое модального окна */
    readonly children: ReactNode;
}

/**
 * Переиспользуемое модальное окно на базе нативного `<dialog closedby="any">`
 * с обработкой клика по подложке, клавиши Escape и единой шапкой.
 */
export function ModalDialog({ isOpen, title, onClose, children }: IModalDialogProps) {
    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (isOpen) {
            if (!dialog.open) {
                dialog.showModal();
            }
        } else if (dialog.open) {
            dialog.close();
        }
    }, [isOpen]);

    const handleDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (!('closedBy' in HTMLDialogElement.prototype)) {
            if (event.target !== dialog) return;
            const rect = dialog.getBoundingClientRect();
            const isDialogContent =
                rect.top <= event.clientY &&
                event.clientY <= rect.top + rect.height &&
                rect.left <= event.clientX &&
                event.clientX <= rect.left + rect.width;

            if (!isDialogContent) {
                dialog.close();
            }
        }
    };

    if (!isOpen) {
        return null;
    }

    return (
        <dialog
            ref={dialogRef}
            closedby="any"
            aria-labelledby={titleId}
            className={styles.dialog}
            onClose={onClose}
            onClick={handleDialogClick}
        >
            <div className={styles.modalShell}>
                <div className={styles.modalTopBar}>
                    <span
                        id={titleId}
                        className={styles.modalSubtitle}
                    >
                        {title}
                    </span>
                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={() => dialogRef.current?.close()}
                        aria-label="Закрыть модальное окно"
                    >
                        ✕ Закрыть
                    </button>
                </div>

                <div className={styles.modalBody}>{children}</div>
            </div>
        </dialog>
    );
}

export default ModalDialog;
