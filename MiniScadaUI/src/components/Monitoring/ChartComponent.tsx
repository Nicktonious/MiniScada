import { memo, useMemo, useRef, useEffect } from 'react';
import ReactEChartsComponent from 'echarts-for-react';
import type { DashboardMode, IChartConfig, ITelemetryPoint } from '../../types/monitoring.ts';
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

function formatTimestamp(isoString: string): string {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) {
        return isoString;
    }
    return d.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}

export const ChartComponent = memo(function ChartComponent({
    chart,
    mode,
    points,
    isLoading,
    error,
}: IChartComponentProps) {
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

    const chartOption = useMemo(() => {
        const isDigital = chart.channel_type === 'DI';
        const isRealtime = mode === 'realtime';

        const seriesData = points.map((p) => [p.timestamp, p.value]);

        const lineColor = isDigital ? '#10b981' : '#3b82f6';
        const areaColorStop = isDigital ? 'rgba(16, 185, 129, 0.2)' : 'rgba(59, 130, 246, 0.2)';

        return {
            backgroundColor: 'transparent',
            animation: !isRealtime,
            grid: {
                top: 24,
                right: 20,
                bottom: mode === 'history' ? 44 : 28,
                left: isDigital ? 64 : 52,
            },
            tooltip: {
                trigger: 'axis',
                backgroundColor: 'rgba(24, 24, 27, 0.9)',
                borderColor: '#3f3f46',
                textStyle: { color: '#f4f4f5', fontSize: 12 },
                formatter: (params: Array<{ value: [string, number]; seriesName?: string }>) => {
                    if (!params || params.length === 0) return '';
                    const item = params[0];
                    const [ts, val] = item.value;
                    const timeStr = formatTimestamp(ts);
                    let displayVal = `${val}`;
                    if (isDigital) {
                        displayVal = val === 1 ? '1 (ВКЛ / ON)' : '0 (ОТКЛ / OFF)';
                    } else if (chart.unit) {
                        displayVal = `${val} ${chart.unit}`;
                    }

                    return `
                        <div style="font-size:11px;color:#a1a1aa;margin-bottom:4px;">${timeStr}</div>
                        <div style="display:flex;align-items:center;gap:6px;">
                            <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${lineColor}"></span>
                            <span style="font-weight:600;color:#fafafa;">${displayVal}</span>
                        </div>
                    `;
                },
            },
            xAxis: {
                type: 'time',
                splitLine: {
                    show: true,
                    lineStyle: { color: 'rgba(255, 255, 255, 0.06)' },
                },
                axisLabel: {
                    color: '#71717a',
                    fontSize: 10,
                    formatter: '{HH}:{mm}:{ss}',
                },
                axisLine: {
                    lineStyle: { color: 'rgba(255, 255, 255, 0.12)' },
                },
            },
            yAxis: isDigital
                ? {
                      type: 'value',
                      min: 0,
                      max: 1,
                      interval: 1,
                      splitLine: {
                          show: true,
                          lineStyle: { color: 'rgba(255, 255, 255, 0.06)' },
                      },
                      axisLine: { show: false },
                      axisLabel: {
                          color: '#71717a',
                          fontSize: 10,
                          formatter: (val: number) => (val === 1 ? '1 (ON)' : '0 (OFF)'),
                      },
                  }
                : {
                      type: 'value',
                      scale: true,
                      splitLine: {
                          show: true,
                          lineStyle: { color: 'rgba(255, 255, 255, 0.06)' },
                      },
                      axisLine: { show: false },
                      axisLabel: {
                          color: '#71717a',
                          fontSize: 10,
                          formatter: (val: number) => (chart.unit ? `${val}` : `${val}`),
                      },
                  },
            dataZoom:
                mode === 'history'
                    ? [
                          {
                              type: 'slider',
                              bottom: 4,
                              height: 18,
                              borderColor: 'transparent',
                              backgroundColor: 'rgba(255, 255, 255, 0.04)',
                              fillerColor: 'rgba(59, 130, 246, 0.2)',
                              handleStyle: { color: '#3b82f6' },
                              textStyle: { color: '#71717a', fontSize: 9 },
                          },
                          {
                              type: 'inside',
                          },
                      ]
                    : [],
            series: [
                {
                    name: chart.custom_title || chart.channel_id,
                    type: 'line',
                    smooth: !isDigital,
                    step: isDigital ? 'end' : undefined,
                    showSymbol: points.length < 5,
                    symbolSize: 4,
                    lineStyle: {
                        color: lineColor,
                        width: 2,
                    },
                    areaStyle: {
                        color: {
                            type: 'linear',
                            x: 0,
                            y: 0,
                            x2: 0,
                            y2: 1,
                            colorStops: [
                                { offset: 0, color: areaColorStop },
                                { offset: 1, color: 'rgba(0, 0, 0, 0)' },
                            ],
                        },
                    },
                    data: seriesData,
                },
            ],
        };
    }, [chart, mode, points]);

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
                <span>Ожидание данных телеметрии...</span>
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
});
