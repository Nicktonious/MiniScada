import test, { describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { useDashboardStore } from '../store/useDashboardStore.ts';
import { fetchChannelHistory } from '../features/monitoring/services/telemetryHistoryService.ts';

describe('Zustand useDashboardStore & telemetryHistoryService', () => {
    beforeEach(() => {
        useDashboardStore.getState().reset();
    });

    test('начальное состояние дашборда: режим realtime, окно 15 мин, пустой список графиков', () => {
        const state = useDashboardStore.getState();
        assert.equal(state.mode, 'realtime');
        assert.equal(state.history_window_minutes, 15);
        assert.equal(state.charts.length, 0);
    });

    test('переключение режима дашборда и глубины истории', () => {
        const store = useDashboardStore.getState();
        store.setMode('history');
        assert.equal(useDashboardStore.getState().mode, 'history');

        store.setHistoryWindow(60);
        assert.equal(useDashboardStore.getState().history_window_minutes, 60);
    });

    test('добавление и удаление виджетов графиков', () => {
        const store = useDashboardStore.getState();

        store.addChart({
            device_id: 'dev_1',
            channel_id: 'ch_temp',
            channel_type: 'AI',
            custom_title: 'Температура котла',
            unit: '°C',
        });

        let charts = useDashboardStore.getState().charts;
        assert.equal(charts.length, 1);
        assert.equal(charts[0].channel_id, 'ch_temp');
        assert.equal(charts[0].channel_type, 'AI');
        assert.equal(charts[0].unit, '°C');

        const widgetId = charts[0].id;

        // Повторное добавление того же канала блокируется
        store.addChart({
            device_id: 'dev_1',
            channel_id: 'ch_temp',
            channel_type: 'AI',
        });
        assert.equal(useDashboardStore.getState().charts.length, 1);

        // Добавление дискретного канала
        store.addChart({
            device_id: 'dev_1',
            channel_id: 'ch_pump_run',
            channel_type: 'DI',
            custom_title: 'Работа насоса',
        });
        assert.equal(useDashboardStore.getState().charts.length, 2);

        // Удаление виджета
        store.removeChart(widgetId);
        charts = useDashboardStore.getState().charts;
        assert.equal(charts.length, 1);
        assert.equal(charts[0].channel_id, 'ch_pump_run');
    });

    test('сериализация и восстановление состояния дашборда (setDashboard & getDashboardConfig)', () => {
        const store = useDashboardStore.getState();

        store.setDashboard({
            mode: 'history',
            history_window_minutes: 180,
            charts: [
                {
                    id: 'w1',
                    device_id: 'dev_2',
                    channel_id: 'flow_rate',
                    channel_type: 'AI',
                    custom_title: 'Расход',
                    unit: 'м³/ч',
                },
            ],
        });

        const cfg = store.getDashboardConfig();
        assert.equal(cfg.mode, 'history');
        assert.equal(cfg.history_window_minutes, 180);
        assert.equal(cfg.charts.length, 1);
        assert.equal(cfg.charts[0].id, 'w1');
    });

    test('fetchChannelHistory формирует корректные DTO ITelemetryPoint', async () => {
        // Подмена глобального fetch
        const originalFetch = globalThis.fetch;
        globalThis.fetch = async (url) => {
            const urlStr = String(url);
            assert.ok(urlStr.includes('device_id=dev_test'));
            assert.ok(urlStr.includes('channel_id=pressure'));
            assert.ok(urlStr.includes('limit=2000'));

            return {
                ok: true,
                status: 200,
                json: async () => ({
                    count: 2,
                    device_id: 'dev_test',
                    channel_id: 'pressure',
                    points: [
                        {
                            recorded_at: '2026-10-30T10:00:00Z',
                            device_id: 'dev_test',
                            channel_id: 'pressure',
                            channel_type: 'AI',
                            raw_value: 100,
                            eng_value: 5.25,
                            quality: 'GOOD',
                            unit: 'bar',
                        },
                        {
                            recorded_at: '2026-10-30T10:01:00Z',
                            device_id: 'dev_test',
                            channel_id: 'pressure',
                            channel_type: 'AI',
                            raw_value: 120,
                            eng_value: null,
                            quality: 'COMM_ERROR',
                            unit: 'bar',
                        },
                    ],
                }),
            };
        };

        try {
            const points = await fetchChannelHistory('dev_test', 'pressure', 15);
            assert.equal(points.length, 2);
            assert.equal(points[0].timestamp, '2026-10-30T10:00:00Z');
            assert.equal(points[0].value, 5.25);
            assert.equal(points[0].quality, 'GOOD');

            // При отсутствии eng_value (null) значение остается null без подмены raw_value или 0
            assert.equal(points[1].timestamp, '2026-10-30T10:01:00Z');
            assert.equal(points[1].value, null);
            assert.equal(points[1].quality, 'COMM_ERROR');
        } finally {
            globalThis.fetch = originalFetch;
        }
    });
});
