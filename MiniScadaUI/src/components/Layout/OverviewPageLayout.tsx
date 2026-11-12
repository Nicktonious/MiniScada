import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './OverviewPageLayout.module.css';

export interface OverviewPageLayoutProps {
    /** Заголовок страницы, ключевые метрики и действия (PageHeader) */
    readonly header?: ReactNode;
    /** Оповещения и баннеры статуса (AlertBanner) */
    readonly banner?: ReactNode;
    /** Устаревшая панель действий (действия перенесены в PageHeader) */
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
    banner,
    toolbar,
    filterBar,
    children,
    modals,
    className,
}: OverviewPageLayoutProps) {
    return (
        <div className={cn(styles.pageContainer, className)}>
            {header}
            {banner}
            {toolbar}
            {filterBar}
            {children}
            {modals}
        </div>
    );
}

export default OverviewPageLayout;
