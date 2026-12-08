import { memo, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import styles from './SummaryHUD.module.css';

export type SummaryMetricTone = 'neutral' | 'online' | 'offline' | 'accent';

export interface ISummaryMetric {
    readonly id?: string;
    readonly label: string;
    readonly value: ReactNode;
    readonly hint?: ReactNode;
    readonly tone?: SummaryMetricTone;
    readonly icon?: ReactNode;
}

export interface ISummaryHUDProps {
    readonly metrics: readonly ISummaryMetric[];
    readonly className?: string;
}

/**
 * Приборная панель сводной статистики (Summary HUD).
 * Отображает ключевые KPI-метрики страницы в виде монолитной сетки карточек.
 */
export function SummaryHUD({ metrics, className }: ISummaryHUDProps) {
    if (!metrics || metrics.length === 0) {
        return null;
    }

    return (
        <section
            className={cn(styles.hudGrid, className)}
            aria-label="Сводные показатели экрана"
        >
            {metrics.map((metric, index) => {
                const key = metric.id || `${metric.label}_${index}`;
                const toneClass =
                    metric.tone === 'online'
                        ? styles.valueOnline
                        : metric.tone === 'accent'
                          ? styles.valueAccent
                          : metric.tone === 'offline'
                            ? styles.valueOffline
                            : undefined;

                return (
                    <div
                        key={key}
                        className={styles.card}
                    >
                        <div className={styles.headerRow}>
                            <span className={styles.label}>{metric.label}</span>
                            {metric.icon && <span aria-hidden="true">{metric.icon}</span>}
                        </div>
                        <div className={styles.valueRow}>
                            <span className={cn(styles.value, toneClass)}>{metric.value}</span>
                            {metric.hint && <span className={styles.hint}>{metric.hint}</span>}
                        </div>
                    </div>
                );
            })}
        </section>
    );
}

export default memo(SummaryHUD);
