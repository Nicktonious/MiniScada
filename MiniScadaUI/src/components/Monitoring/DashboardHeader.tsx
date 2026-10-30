import { memo } from 'react';
import type { DashboardMode } from '../../types/monitoring.ts';
import { Button } from '../ui/Button/Button.tsx';
import styles from './Monitoring.module.css';

export interface IDashboardHeaderProps {
    readonly mode: DashboardMode;
    readonly historyWindowMinutes: number;
    readonly onModeChange: (mode: DashboardMode) => void;
    readonly onHistoryWindowChange: (minutes: number) => void;
    readonly onOpenAddModal: () => void;
}

const HISTORY_WINDOW_OPTIONS: readonly { readonly value: number; readonly label: string }[] = [
    { value: 15, label: '15 мин' },
    { value: 30, label: '30 мин' },
    { value: 60, label: '1 час' },
    { value: 180, label: '3 часа' },
];

export const DashboardHeader = memo(function DashboardHeader({
    mode,
    historyWindowMinutes,
    onModeChange,
    onHistoryWindowChange,
    onOpenAddModal,
}: IDashboardHeaderProps) {
    return (
        <div className={styles.dashboardHeader}>
            <div className={styles.headerControlsLeft}>
                {/* Переключатель режимов: Real-time vs History */}
                <div
                    className={styles.modeSegmentedControl}
                    role="group"
                    aria-label="Режим отображения"
                >
                    <button
                        type="button"
                        className={`${styles.modeButton} ${mode === 'realtime' ? styles.modeButtonActive : ''}`}
                        onClick={() => onModeChange('realtime')}
                    >
                        <span
                            className={styles.pulseLiveDot}
                            aria-hidden="true"
                        />
                        Реальное время
                    </button>
                    <button
                        type="button"
                        className={`${styles.modeButton} ${mode === 'history' ? styles.modeButtonActive : ''}`}
                        onClick={() => onModeChange('history')}
                    >
                        История
                    </button>
                </div>

                {/* Селектор глубины истории (только в режиме History) */}
                {mode === 'history' && (
                    <div
                        className={styles.historyWindowSelector}
                        role="group"
                        aria-label="Глубина истории"
                    >
                        <span className={styles.historyWindowLabel}>Окно:</span>
                        {HISTORY_WINDOW_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                className={`${styles.windowPill} ${historyWindowMinutes === opt.value ? styles.windowPillActive : ''}`}
                                onClick={() => onHistoryWindowChange(opt.value)}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className={styles.headerControlsRight}>
                <Button
                    variant="primary"
                    size="md"
                    onClick={onOpenAddModal}
                    icon={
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
                    }
                >
                    Добавить график
                </Button>
            </div>
        </div>
    );
});
