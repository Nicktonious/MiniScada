import { memo, useMemo, useRef, useEffect } from 'react';
import ReactEChartsComponent from 'echarts-for-react';
import { useTheme } from '../../../hooks/useTheme.ts';
import type { DashboardMode, IChartConfig, ITelemetryPoint } from '../../../types/monitoring.ts';
import { formatTimestamp } from '../../../utils/telemetryFormatter.ts';
import styles from './Monitoring.module.css';

// Обработка ESM/CJS импорта в Vite
const ReactECharts =
    (ReactEChartsComponent as unknown as { default?: typeof ReactEChartsComponent }).default ||
    ReactEChartsComponent;

export interface IBuildChartOptionParams {
    readonly chart: IChartConfig;
    readonly mode: DashboardMode;
    readonly points: readonly ITelemetryPoint[];
    readonly isDark: boolean;
}

/**
 * Чистая функция для построения опций графика ECharts:
 * - Настройка осей (time / value) и сетки
 * - Градиентная заливка области под графиком
 * - Тултип с форматированием физических единиц и дискретных состояний
 * - Слайдер dataZoom для режима истории
 */
export function buildMonitoringChartOption({
    chart,
    mode,
    points,
    isDark,
}: IBuildChartOptionParams) {
    const isDigital = chart.channel_type === 'DI';
    const isRealtime = mode === 'realtime';

    const seriesData = points.map((p) => [p.timestamp, p.value]);
    const lineColor = isDigital ? '#10b981' : '#3b82f6';
    const areaColorStop = isDigital ? 'rgba(16, 185, 129, 0.2)' : 'rgba(59, 130, 246, 0.2)';

    const splitLineColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
    const axisLineColor = isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.15)';
    const labelColor = isDark ? '#9ca3af' : '#6b6375';
    const tooltipBg = isDark ? 'rgba(24, 24, 27, 0.95)' : 'rgba(255, 255, 255, 0.95)';
    const tooltipBorder = isDark ? '#3f3f46' : '#e5e4e7';
    const tooltipTitleColor = isDark ? '#a1a1aa' : '#6b6375';
    const tooltipValueColor = isDark ? '#fafafa' : '#08060d';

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
            backgroundColor: tooltipBg,
            borderColor: tooltipBorder,
            textStyle: { color: tooltipValueColor, fontSize: 12 },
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
                    <div style="font-size:11px;color:${tooltipTitleColor};margin-bottom:4px;">${timeStr}</div>
                    <div style="display:flex;align-items:center;gap:6px;">
                        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${lineColor}"></span>
                        <span style="font-weight:600;color:${tooltipValueColor};">${displayVal}</span>
                    </div>
                `;
            },
        },
        xAxis: {
            type: 'time',
            splitLine: {
                show: true,
                lineStyle: { color: splitLineColor },
            },
            axisLabel: {
                color: labelColor,
                fontSize: 10,
                formatter: '{HH}:{mm}:{ss}',
            },
            axisLine: {
                lineStyle: { color: axisLineColor },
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
                      lineStyle: { color: splitLineColor },
                  },
                  axisLine: { show: false },
                  axisLabel: {
                      color: labelColor,
                      fontSize: 10,
                      formatter: (val: number) => (val === 1 ? '1 (ON)' : '0 (OFF)'),
                  },
              }
            : {
                  type: 'value',
                  scale: true,
                  splitLine: {
                      show: true,
                      lineStyle: { color: splitLineColor },
                  },
                  axisLine: { show: false },
                  axisLabel: {
                      color: labelColor,
                      fontSize: 10,
                      formatter: (val: number) => `${val}`,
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
                          backgroundColor: isDark
                              ? 'rgba(255, 255, 255, 0.04)'
                              : 'rgba(0, 0, 0, 0.04)',
                          fillerColor: 'rgba(59, 130, 246, 0.2)',
                          handleStyle: { color: '#3b82f6' },
                          textStyle: { color: labelColor, fontSize: 9 },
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
}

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
