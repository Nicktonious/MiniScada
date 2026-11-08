import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './OverviewPageLayout.module.css';

export interface OverviewPageLayoutProps {
    /** Заголовок страницы и ключевые метрики (PageHeader) */
    readonly header?: ReactNode;
    /** Панель управления и глобальных действий сущности (ConfigPanel / ActionToolbar) */
    readonly toolbar?: ReactNode;
    /** Панель фильтрации и поиска (FilterBar) */
    readonly filterBar?: ReactNode;
    /** Основное содержимое (таблица, сетка карточек или EmptyState) */
    readonly children: ReactNode;
    /** Модальные диалоговые окна экрана */
    readonly modals?: ReactNode;
    readonly className?: string;
}

/**
 * Стандартный вертикальный макет обзорного экрана реестра сущностей (устройства, каналы, двойники).
 */
export function OverviewPageLayout({
    header,
    toolbar,
    filterBar,
    children,
    modals,
    className,
}: OverviewPageLayoutProps) {
    return (
        <div className={cn(styles.pageContainer, className)}>
            {header}
            {toolbar}
            {filterBar}
            {children}
            {modals}
        </div>
    );
}

export default OverviewPageLayout;
