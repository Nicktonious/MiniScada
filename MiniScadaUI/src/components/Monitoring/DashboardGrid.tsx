import { memo } from 'react';
import type { DashboardMode, IChartConfig } from '../../types/monitoring.ts';
import { Button } from '../ui/Button/Button.tsx';
import { EmptyState } from '../ui/EmptyState/EmptyState.tsx';
import { ChartWidget } from './ChartWidget.tsx';
import styles from './Monitoring.module.css';

export interface IDashboardGridProps {
    readonly charts: readonly IChartConfig[];
    readonly mode: DashboardMode;
    readonly historyWindowMinutes: number;
    readonly onRemoveChart: (id: string) => void;
    readonly onOpenAddModal: () => void;
}

export function DashboardGrid({
    charts,
    mode,
    historyWindowMinutes,
    onRemoveChart,
    onOpenAddModal,
}: IDashboardGridProps) {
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
                    mode={mode}
                    historyWindowMinutes={historyWindowMinutes}
                    onRemove={onRemoveChart}
                />
            ))}
        </div>
    );
}

export default memo(DashboardGrid);
