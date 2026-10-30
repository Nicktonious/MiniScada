import { create } from 'zustand';
import type { DashboardMode, IChartConfig, IDashboardConfig } from '../types/monitoring.ts';

export interface IDashboardStoreState {
    readonly mode: DashboardMode;
    readonly history_window_minutes: number;
    readonly charts: readonly IChartConfig[];

    readonly setMode: (mode: DashboardMode) => void;
    readonly setHistoryWindow: (minutes: number) => void;
    readonly addChart: (chart: Omit<IChartConfig, 'id'> & { readonly id?: string }) => void;
    readonly removeChart: (id: string) => void;
    readonly setDashboard: (config?: IDashboardConfig | null) => void;
    readonly getDashboardConfig: () => IDashboardConfig;
    readonly reset: () => void;
}

const DEFAULT_HISTORY_WINDOW = 15;

function generateWidgetId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `widget_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

export const useDashboardStore = create<IDashboardStoreState>((set, get) => ({
    mode: 'realtime',
    history_window_minutes: DEFAULT_HISTORY_WINDOW,
    charts: [],

    setMode: (mode: DashboardMode) => {
        set({ mode });
    },

    setHistoryWindow: (minutes: number) => {
        set({ history_window_minutes: minutes });
    },

    addChart: (chart) => {
        const id = chart.id || generateWidgetId();
        const newChart: IChartConfig = {
            id,
            device_id: chart.device_id,
            channel_id: chart.channel_id,
            channel_type: chart.channel_type,
            custom_title: chart.custom_title,
            unit: chart.unit,
        };

        set((state) => {
            // Предотвращаем дублирование того же канала на дашборде
            const exists = state.charts.some(
                (c) => c.device_id === newChart.device_id && c.channel_id === newChart.channel_id,
            );
            if (exists) {
                return state;
            }
            return {
                charts: [...state.charts, newChart],
            };
        });
    },

    removeChart: (id: string) => {
        set((state) => ({
            charts: state.charts.filter((c) => c.id !== id),
        }));
    },

    setDashboard: (config) => {
        if (!config) {
            set({
                mode: 'realtime',
                history_window_minutes: DEFAULT_HISTORY_WINDOW,
                charts: [],
            });
            return;
        }

        set({
            mode: config.mode === 'history' ? 'history' : 'realtime',
            history_window_minutes: config.history_window_minutes || DEFAULT_HISTORY_WINDOW,
            charts: Array.isArray(config.charts) ? config.charts : [],
        });
    },

    getDashboardConfig: () => {
        const { mode, history_window_minutes, charts } = get();
        return {
            mode,
            history_window_minutes,
            charts,
        };
    },

    reset: () => {
        set({
            mode: 'realtime',
            history_window_minutes: DEFAULT_HISTORY_WINDOW,
            charts: [],
        });
    },
}));
