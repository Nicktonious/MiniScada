import { memo, useMemo } from 'react';
import type { DashboardMode } from '../../types/monitoring.ts';
import { Button } from '../ui/Button/Button.tsx';
import {
    SegmentedControl,
    type ISegmentedOption,
} from '../ui/SegmentedControl/SegmentedControl.tsx';
import styles from './Monitoring.module.css';

export interface IDashboardHeaderProps {
    readonly mode: DashboardMode;
    readonly historyWindowMinutes: number;
    readonly onModeChange: (mode: DashboardMode) => void;
    readonly onHistoryWindowChange: (minutes: number) => void;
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

export function DashboardHeader({
    mode,
    historyWindowMinutes,
    onModeChange,
    onHistoryWindowChange,
    onOpenAddModal,
}: IDashboardHeaderProps) {
    const currentWindowStr = useMemo(() => String(historyWindowMinutes), [historyWindowMinutes]);

    return (
        <div className={styles.dashboardHeader}>
            <div className={styles.headerControlsLeft}>
                {/* Унифицированный переключатель режимов через общий SegmentedControl */}
                <SegmentedControl<DashboardMode>
                    options={MODE_OPTIONS}
                    value={mode}
                    onChange={onModeChange}
                    ariaLabel="Режим отображения дашборда"
                />

                {/* Селектор глубины истории через общий SegmentedControl (только в режиме History) */}
                {mode === 'history' && (
                    <div
                        className={styles.historyWindowContainer}
                        role="group"
                        aria-label="Глубина истории"
                    >
                        <span className={styles.historyWindowLabel}>Окно:</span>
                        <SegmentedControl<string>
                            options={HISTORY_WINDOW_OPTIONS}
                            value={currentWindowStr}
                            onChange={(val) => onHistoryWindowChange(Number(val))}
                            ariaLabel="Выбор временного окна ретроспективного анализа"
                        />
                    </div>
                )}
            </div>

            <div className={styles.headerControlsRight}>
                <Button
                    variant="primary"
                    size="md"
                    onClick={onOpenAddModal}
                >
                    <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <line
                            x1="12"
                            y1="5"
                            x2="12"
                            y2="19"
                        />
                        <line
                            x1="5"
                            y1="12"
                            x2="19"
                            y2="12"
                        />
                    </svg>
                    <span>Добавить график</span>
                </Button>
            </div>
        </div>
    );
}

export default memo(DashboardHeader);
