import { memo, useMemo, useState } from 'react';
import { useDashboardStore } from '../../../store/useDashboardStore';
import type { DashboardMode, IChartConfig } from '../../../types/monitoring';
import { OverviewPageLayout } from '../../../components/layout';
import {
    Button,
    EmptyState,
    PageHeader,
    SegmentedControl,
    SummaryHUD,
    type ISegmentedOption,
    type ISummaryMetric,
} from '../../../components/ui';
import { AddChartModal } from './AddChartModal';
import { ChartWidget } from './ChartWidget';
import styles from './Monitoring.module.css';

const MODE_OPTIONS: readonly ISegmentedOption<DashboardMode>[] = [
    {
        id: 'realtime',
        label: (
            <span className={styles.segmentedLiveLabel}>
                <span
                    className={styles.pulseLiveDot}
                    aria-hidden="true"
                />
                <span>Реальное время</span>
            </span>
        ),
    },
    {
        id: 'history',
        label: 'История',
    },
];

const HISTORY_WINDOW_OPTIONS: readonly ISegmentedOption<string>[] = [
    { id: '15', label: '15 мин' },
    { id: '30', label: '30 мин' },
    { id: '60', label: '1 час' },
    { id: '180', label: '3 часа' },
];

interface IMonitoringToolbarProps {
    readonly mode: DashboardMode;
    readonly historyWindowMinutes: number;
    readonly onModeChange: (mode: DashboardMode) => void;
    readonly onHistoryWindowChange: (minutes: number) => void;
    readonly onOpenAddModal: () => void;
}

function MonitoringToolbar({
    mode,
    historyWindowMinutes,
    onModeChange,
    onHistoryWindowChange,
    onOpenAddModal,
}: IMonitoringToolbarProps) {
    const currentWindowStr = useMemo(() => String(historyWindowMinutes), [historyWindowMinutes]);

    return (
        <div className={styles.dashboardHeader}>
            <div className={styles.headerLeftGroup}>
                <div className={styles.controlBlock}>
                    <span className={styles.controlLabel}>Режим отображения:</span>
                    <SegmentedControl
                        options={MODE_OPTIONS}
                        value={mode}
                        onChange={(newMode) => onModeChange(newMode as DashboardMode)}
                        ariaLabel="Переключение режима дашборда"
                    />
                </div>

                {mode === 'history' && (
                    <div className={styles.controlBlock}>
                        <span className={styles.controlLabel}>Глубина среза:</span>
                        <SegmentedControl
                            options={HISTORY_WINDOW_OPTIONS}
                            value={currentWindowStr}
                            onChange={(val) => onHistoryWindowChange(Number(val))}
                            ariaLabel="Выбор интервала истории"
                        />
                    </div>
                )}
            </div>

            <div className={styles.headerRightGroup}>
                <Button
                    variant="primary"
                    size="md"
                    onClick={onOpenAddModal}
                    title="Добавить новый график технологического сигнала"
                >
                    + Добавить график
                </Button>
            </div>
        </div>
    );
}

interface IMonitoringGridProps {
    readonly charts: readonly IChartConfig[];
    readonly onOpenAddModal: () => void;
}

function MonitoringGrid({ charts, onOpenAddModal }: IMonitoringGridProps) {
    if (charts.length === 0) {
        return (
            <div className={styles.emptyGridContainer}>
                <EmptyState
                    title="Графики сигналов не настроены"
                    description="Добавьте аналоговые (AI) или дискретные (DI) сигналы с подключенных Modbus устройств для потокового наблюдения в реальном времени или ретроспективного анализа истории телеметрии."
                >
                    <div className={styles.emptyActionWrapper}>
                        <Button
                            variant="primary"
                            onClick={onOpenAddModal}
                        >
                            Добавить первый график
                        </Button>
                    </div>
                </EmptyState>
            </div>
        );
    }

    return (
        <div className={styles.dashboardGrid}>
            {charts.map((chart) => (
                <ChartWidget
                    key={chart.id}
                    chart={chart}
                />
            ))}
        </div>
    );
}

/**
 * Главный экран вкладки «Мониторинг сигналов».
 */
export function MonitoringView() {
    const charts = useDashboardStore((state) => state.charts);
    const mode = useDashboardStore((state) => state.mode);
    const historyWindowMinutes = useDashboardStore((state) => state.history_window_minutes);
    const setMode = useDashboardStore((state) => state.setMode);
    const setHistoryWindow = useDashboardStore((state) => state.setHistoryWindow);

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);

    const summaryMetrics: readonly ISummaryMetric[] = useMemo(
        () => [
            {
                label: 'Виджетов на панели',
                value: charts.length,
                tone: 'neutral',
            },
            {
                label: 'Текущий режим',
                value: mode === 'realtime' ? 'Realtime (Live)' : 'История (БД)',
                tone: mode === 'realtime' ? 'online' : 'accent',
            },
            {
                label: 'Глубина среза',
                value: `${historyWindowMinutes} мин`,
                subValue: mode === 'realtime' ? 'скользящее окно' : 'ретроспектива',
                tone: 'neutral',
            },
        ],
        [charts.length, mode, historyWindowMinutes],
    );

    return (
        <OverviewPageLayout
            header={
                <PageHeader
                    title="Мониторинг сигналов"
                    subtitle="Потоковая визуализация параметров технологического процесса в реальном времени и ретроспективный анализ данных телеметрии."
                />
            }
            summary={<SummaryHUD metrics={summaryMetrics} />}
            filterBar={
                <MonitoringToolbar
                    mode={mode}
                    historyWindowMinutes={historyWindowMinutes}
                    onModeChange={setMode}
                    onHistoryWindowChange={setHistoryWindow}
                    onOpenAddModal={() => setIsAddModalOpen(true)}
                />
            }
            modals={
                <AddChartModal
                    isOpen={isAddModalOpen}
                    onClose={() => setIsAddModalOpen(false)}
                />
            }
        >
            <MonitoringGrid
                charts={charts}
                onOpenAddModal={() => setIsAddModalOpen(true)}
            />
        </OverviewPageLayout>
    );
}

export default memo(MonitoringView);
