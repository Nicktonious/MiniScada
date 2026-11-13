import { memo } from 'react';
import { useDevices } from '../../../store/useDeviceConfigStore.ts';
import { useDashboardStore } from '../../../store/useDashboardStore.ts';
import type { IChartConfig } from '../../../types/monitoring.ts';
import { formatTelemetryValue, formatTimestamp } from '../../../utils/telemetryFormatter.ts';
import { Button, ChannelTypeBadge } from '../../../components/ui';
import { ChartComponent } from './ChartComponent.tsx';
import { useChartData } from '../hooks/useChartData.ts';
import styles from './Monitoring.module.css';

export interface IChartWidgetProps {
    readonly chart: IChartConfig;
}

export function ChartWidget({ chart }: IChartWidgetProps) {
    const devices = useDevices();
    const mode = useDashboardStore((state) => state.mode);
    const historyWindowMinutes = useDashboardStore((state) => state.history_window_minutes);
    const removeChart = useDashboardStore((state) => state.removeChart);

    const { points, isLoading, error, latestPoint } = useChartData(
        chart,
        mode,
        historyWindowMinutes,
    );

    // Поиск наименования связанного устройства
    const matchedDevice = devices.find((d) => d.device_id === chart.device_id);
    const deviceLabel = matchedDevice?.name || chart.device_id;
    const title = chart.custom_title || chart.channel_id;

    // Унифицированное форматирование текущего значения через чистый утилитный хелпер
    const latestDisplay = formatTelemetryValue(
        latestPoint?.value,
        chart.channel_type,
        chart.unit,
    );

    const tooltipTimestamp = latestPoint?.timestamp
        ? formatTimestamp(latestPoint.timestamp)
        : 'нет данных';

    return (
        <div className={styles.widgetCard}>
            <div className={styles.widgetHeader}>
                <div className={styles.widgetTitleGroup}>
                    <div className={styles.widgetTitleRow}>
                        <h3
                            className={styles.widgetTitle}
                            title={title}
                        >
                            {title}
                        </h3>
                        <ChannelTypeBadge type={chart.channel_type} />
                    </div>
                    <div className={styles.widgetSubtitle}>
                        <span className={styles.deviceTag}>{deviceLabel}</span>
                        <span className={styles.channelTag}>{chart.channel_id}</span>
                    </div>
                </div>

                <div className={styles.widgetActionsGroup}>
                    <div
                        className={styles.latestValueBadge}
                        title={`Последнее значение (${tooltipTimestamp})`}
                    >
                        <span className={styles.latestValueLabel}>Текущее:</span>
                        <span
                            className={
                                chart.channel_type === 'DI' && latestPoint?.value === 1
                                    ? styles.valDigitalOn
                                    : styles.valNormal
                            }
                        >
                            {latestDisplay}
                        </span>
                    </div>

                    <Button
                        variant="ghost"
                        size="sm"
                        className={styles.removeWidgetBtn}
                        onClick={() => removeChart(chart.id)}
                        title="Удалить график с дашборда"
                        aria-label="Удалить график"
                    >
                        <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            <line
                                x1="10"
                                y1="11"
                                x2="10"
                                y2="17"
                            />
                            <line
                                x1="14"
                                y1="11"
                                x2="14"
                                y2="17"
                            />
                        </svg>
                    </Button>
                </div>
            </div>

            <div className={styles.widgetBody}>
                <ChartComponent
                    chart={chart}
                    mode={mode}
                    points={points}
                    isLoading={isLoading}
                    error={error}
                />
            </div>
        </div>
    );
}

export default memo(ChartWidget);
