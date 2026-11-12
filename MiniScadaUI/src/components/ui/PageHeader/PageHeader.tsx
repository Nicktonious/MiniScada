import { memo, type ReactNode } from 'react';
import styles from './PageHeader.module.css';

export interface IPageStatItem {
    readonly label: string;
    readonly value: ReactNode;
}

export interface IPageHeaderProps {
    readonly title: string;
    readonly subtitle?: string;
    readonly stats?: readonly IPageStatItem[];
    readonly actions?: ReactNode;
}

/**
 * Шапка страницы/вкладки приложения с заголовком, подзаголовком, плашками сводной статистики и действиями.
 */
export function PageHeader({ title, subtitle, stats, actions }: IPageHeaderProps) {
    return (
        <header className={styles.header}>
            <div className={styles.titleArea}>
                <h2 className={styles.title}>{title}</h2>
                {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            </div>

            {(Boolean(stats && stats.length > 0) || Boolean(actions)) && (
                <div className={styles.headerRight}>
                    {stats && stats.length > 0 && (
                        <div className={styles.statsBar}>
                            {stats.map((stat) => (
                                <div
                                    key={stat.label}
                                    className={styles.statBadge}
                                >
                                    <span>{stat.label}:</span>
                                    <span className={styles.statValue}>{stat.value}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    {actions && <div className={styles.actionsBar}>{actions}</div>}
                </div>
            )}
        </header>
    );
}

export default memo(PageHeader);
