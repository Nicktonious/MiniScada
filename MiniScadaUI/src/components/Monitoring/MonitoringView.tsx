import { useState, useCallback } from 'react';
import { useDashboardStore } from '../../store/useDashboardStore.ts';
import type { DashboardMode, IChartConfig } from '../../types/monitoring.ts';
import { OverviewPageLayout } from '../Layout/OverviewPageLayout.tsx';
import { PageHeader } from '../ui/PageHeader/PageHeader.tsx';
import { AddChartModal } from './AddChartModal.tsx';
import { DashboardGrid } from './DashboardGrid.tsx';
import { DashboardHeader } from './DashboardHeader.tsx';

export function MonitoringView() {
    const mode = useDashboardStore((state) => state.mode);
    const historyWindowMinutes = useDashboardStore((state) => state.history_window_minutes);
    const charts = useDashboardStore((state) => state.charts);
    const setMode = useDashboardStore((state) => state.setMode);
    const setHistoryWindow = useDashboardStore((state) => state.setHistoryWindow);
    const addChart = useDashboardStore((state) => state.addChart);
    const removeChart = useDashboardStore((state) => state.removeChart);

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);

    const handleOpenAddModal = useCallback(() => {
        setIsAddModalOpen(true);
    }, []);

    const handleCloseAddModal = useCallback(() => {
        setIsAddModalOpen(false);
    }, []);

    const handleAddChart = useCallback(
        (chart: Omit<IChartConfig, 'id'>) => {
            addChart(chart);
        },
        [addChart],
    );

    const handleRemoveChart = useCallback(
        (id: string) => {
            removeChart(id);
        },
        [removeChart],
    );

    const handleModeChange = useCallback(
        (newMode: DashboardMode) => {
            setMode(newMode);
        },
        [setMode],
    );

    const handleHistoryWindowChange = useCallback(
        (minutes: number) => {
            setHistoryWindow(minutes);
        },
        [setHistoryWindow],
    );

    return (
        <OverviewPageLayout
            header={
                <PageHeader
                    title="Мониторинг сигналов"
                    subtitle="Потоковая визуализация параметров технологического процесса в реальном времени и ретроспективный анализ данных телеметрии."
                    stats={[
                        { label: 'Виджетов на панели', value: charts.length },
                        {
                            label: 'Текущий режим',
                            value: mode === 'realtime' ? 'Realtime (Live)' : 'История (БД)',
                        },
                        {
                            label: 'Глубина среза',
                            value: `${historyWindowMinutes} мин`,
                        },
                    ]}
                />
            }
            filterBar={
                <DashboardHeader
                    mode={mode}
                    historyWindowMinutes={historyWindowMinutes}
                    onModeChange={handleModeChange}
                    onHistoryWindowChange={handleHistoryWindowChange}
                    onOpenAddModal={handleOpenAddModal}
                />
            }
            modals={
                <AddChartModal
                    isOpen={isAddModalOpen}
                    onClose={handleCloseAddModal}
                    onAdd={handleAddChart}
                    existingCharts={charts}
                />
            }
        >
            <DashboardGrid
                charts={charts}
                mode={mode}
                historyWindowMinutes={historyWindowMinutes}
                onRemoveChart={handleRemoveChart}
                onOpenAddModal={handleOpenAddModal}
            />
        </OverviewPageLayout>
    );
}

export default MonitoringView;
