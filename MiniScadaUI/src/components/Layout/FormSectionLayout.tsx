import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './FormSectionLayout.module.css';

export interface FormSectionLayoutProps {
    /** Заголовок секции формы */
    readonly title: ReactNode;
    /** Действие справа от заголовка (например, кнопка «+ Добавить») */
    readonly actionSlot?: ReactNode;
    /** Подсказка, если секция пуста */
    readonly hint?: ReactNode;
    /** Содержимое секции (поля ввода, таблицы, списки) */
    readonly children?: ReactNode;
    readonly className?: string;
}

/**
 * Презентационный макет секции сложной формы или редактора (FormSectionLayout).
 */
export function FormSectionLayout({
    title,
    actionSlot,
    hint,
    children,
    className,
}: FormSectionLayoutProps) {
    return (
        <section className={cn(styles.editorSection, className)}>
            <div className={styles.sectionHeaderRow}>
                {typeof title === 'string' ? (
                    <h4 className={styles.sectionSubTitle}>{title}</h4>
                ) : (
                    title
                )}
                {actionSlot}
            </div>

            {hint && <p className={styles.emptyHint}>{hint}</p>}

            {children}
        </section>
    );
}

export default FormSectionLayout;
