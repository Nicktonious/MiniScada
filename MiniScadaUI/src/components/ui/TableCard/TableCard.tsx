import { memo, type ReactNode } from 'react';
import styles from './TableCard.module.css';

export interface ITableCardProps {
    /** Опциональный заголовок секции группировки над таблицей */
    readonly groupTitle?: string;
    /** Опциональный текст счетчика справа в баннере группировки */
    readonly groupCountLabel?: string;
    /** Элемент `<table>` */
    readonly children: ReactNode;
}

/**
 * Карточка-обертка таблицы данных с горизонтальным скроллом и опциональной шапкой группировки.
 */
export function TableCard({ groupTitle, groupCountLabel, children }: ITableCardProps) {
    return (
        <div className={styles.tableCard}>
            {groupTitle && (
                <div className={styles.groupBanner}>
                    <span className={styles.groupBannerTitle}>{groupTitle}</span>
                    {groupCountLabel && (
                        <span className={styles.groupBannerCount}>{groupCountLabel}</span>
                    )}
                </div>
            )}

            <div className={styles.tableScroll}>{children}</div>
        </div>
    );
}

export default memo(TableCard);
