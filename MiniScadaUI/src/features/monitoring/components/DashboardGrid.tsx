import { memo } from 'react';
import { useDashboardStore } from '../../../store/useDashboardStore.ts';
import { Button, EmptyState } from '../../../components/ui';
import { ChartWidget } from './ChartWidget.tsx';
import styles from './Monitoring.module.css';

export interface IDashboardGridProps {
    readonly onOpenAddModal: () => void;
}

export function DashboardGrid({ onOpenAddModal }: IDashboardGridProps) {
    const charts = useDashboardStore((state) => state.charts);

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

export default memo(DashboardGrid);
