import { useState } from 'react';
import { useDashboardStore } from '../../../store/useDashboardStore.ts';
import { OverviewPageLayout } from '../../../components/layout';
import { PageHeader } from '../../../components/ui';
import { AddChartModal } from './AddChartModal.tsx';
import { DashboardGrid } from './DashboardGrid.tsx';
import { DashboardHeader } from './DashboardHeader.tsx';

export function MonitoringView() {
    const mode = useDashboardStore((state) => state.mode);
    const historyWindowMinutes = useDashboardStore((state) => state.history_window_minutes);
    const chartsCount = useDashboardStore((state) => state.charts.length);

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);

    return (
        <OverviewPageLayout
            header={
                <PageHeader
                    title="Мониторинг сигналов"
                    subtitle="Потоковая визуализация параметров технологического процесса в реальном времени и ретроспективный анализ данных телеметрии."
                    stats={[
                        { label: 'Виджетов на панели', value: chartsCount },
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
            filterBar={<DashboardHeader onOpenAddModal={() => setIsAddModalOpen(true)} />}
            modals={
                <AddChartModal
                    isOpen={isAddModalOpen}
                    onClose={() => setIsAddModalOpen(false)}
                />
            }
        >
            <DashboardGrid onOpenAddModal={() => setIsAddModalOpen(true)} />
        </OverviewPageLayout>
    );
}

export default MonitoringView;
