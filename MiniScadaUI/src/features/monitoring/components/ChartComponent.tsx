import { memo, useMemo, useRef, useEffect } from 'react';
import ReactEChartsComponent from 'echarts-for-react';
import { useTheme } from '../../../hooks/useTheme.ts';
import type { DashboardMode, IChartConfig, ITelemetryPoint } from '../../../types/monitoring.ts';
import { buildMonitoringChartOption } from '../utils/buildMonitoringChartOption.ts';
import styles from './Monitoring.module.css';

// Обработка ESM/CJS импорта в Vite
const ReactECharts =
    (ReactEChartsComponent as unknown as { default?: typeof ReactEChartsComponent }).default ||
    ReactEChartsComponent;

export interface IChartComponentProps {
    readonly chart: IChartConfig;
    readonly mode: DashboardMode;
    readonly points: readonly ITelemetryPoint[];
    readonly isLoading: boolean;
    readonly error: string | null;
}

export function ChartComponent({
    chart,
    mode,
    points,
    isLoading,
    error,
}: IChartComponentProps) {
    const { theme } = useTheme();
    const isDark = theme === 'dark';
    const echartsRef = useRef<any>(null);

    // Очистка экземпляра ECharts при демонтировании карточки
    useEffect(() => {
        return () => {
            if (echartsRef.current) {
                try {
                    const inst = echartsRef.current.getEchartsInstance?.();
                    if (inst && typeof inst.dispose === 'function') {
                        inst.dispose();
                    }
                } catch {
                    // ignore dispose error
                }
            }
        };
    }, []);

    const chartOption = useMemo(
        () => buildMonitoringChartOption({ chart, mode, points, isDark }),
        [chart, mode, points, isDark],
    );

    if (error) {
        return (
            <div className={styles.chartErrorState}>
                <span className={styles.chartErrorIcon}>⚠</span>
                <span>{error}</span>
            </div>
        );
    }

    if (isLoading) {
        return (
            <div className={styles.chartLoadingState}>
                <div className={styles.spinner} />
                <span>Загрузка данных истории...</span>
            </div>
        );
    }

    if (points.length === 0) {
        return (
            <div className={styles.chartEmptyState}>
                <span>
                    {mode === 'history'
                        ? 'Нет исторических данных за выбранный период'
                        : 'Ожидание данных телеметрии...'}
                </span>
            </div>
        );
    }

    return (
        <div className={styles.chartCanvasWrapper}>
            <ReactECharts
                ref={echartsRef}
                option={chartOption}
                style={{ height: '100%', width: '100%' }}
                notMerge={false}
                lazyUpdate={true}
            />
        </div>
    );
}

export default memo(ChartComponent);
