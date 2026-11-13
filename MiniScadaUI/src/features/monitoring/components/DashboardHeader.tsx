import { memo, useMemo } from 'react';
import { useDashboardStore } from '../../../store/useDashboardStore.ts';
import type { DashboardMode } from '../../../types/monitoring.ts';
import { Button, SegmentedControl, type ISegmentedOption } from '../../../components/ui';
import styles from './Monitoring.module.css';

export interface IDashboardHeaderProps {
    readonly onOpenAddModal: () => void;
}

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

export function DashboardHeader({ onOpenAddModal }: IDashboardHeaderProps) {
    const mode = useDashboardStore((state) => state.mode);
    const historyWindowMinutes = useDashboardStore((state) => state.history_window_minutes);
    const setMode = useDashboardStore((state) => state.setMode);
    const setHistoryWindow = useDashboardStore((state) => state.setHistoryWindow);

    const currentWindowStr = useMemo(() => String(historyWindowMinutes), [historyWindowMinutes]);

    return (
        <div className={styles.dashboardHeader}>
            <div className={styles.headerLeftGroup}>
                <div className={styles.controlBlock}>
                    <span className={styles.controlLabel}>Режим отображения:</span>
                    <SegmentedControl
                        options={MODE_OPTIONS}
                        value={mode}
                        onChange={(newMode) => setMode(newMode as DashboardMode)}
                        ariaLabel="Переключение режима дашборда"
                    />
                </div>

                {mode === 'history' && (
                    <div className={styles.controlBlock}>
                        <span className={styles.controlLabel}>Глубина среза:</span>
                        <SegmentedControl
                            options={HISTORY_WINDOW_OPTIONS}
                            value={currentWindowStr}
                            onChange={(val) => setHistoryWindow(Number(val))}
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

export default memo(DashboardHeader);
