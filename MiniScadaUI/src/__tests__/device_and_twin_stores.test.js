import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { useDeviceConfigStore } from '../store/useDeviceConfigStore.ts';
import { useTwinConfigStore } from '../store/useTwinConfigStore.ts';
import { useDashboardStore } from '../store/useDashboardStore.ts';

describe('Zustand useDeviceConfigStore', () => {
    let originalFetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        useDeviceConfigStore.getState().reset();
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    test('fetchDevices корректно сохраняет пустой массив [] при отсутствии устройств на сервере', async () => {
        // Установим предварительно какие-то данные
        useDeviceConfigStore.getState().setDevices([
            {
                device_id: 'old_dev',
                name: 'Старое устройство',
                slave_id: 1,
                enabled: true,
                channels: [],
            },
        ]);
        assert.equal(useDeviceConfigStore.getState().devices.length, 1);

        globalThis.fetch = async () => {
            return new Response(JSON.stringify({ devices: [], count: 0 }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await useDeviceConfigStore.getState().fetchDevices();

        const state = useDeviceConfigStore.getState();
        assert.equal(state.devices.length, 0);
        assert.equal(state.isLoading, false);
        assert.equal(state.error, null);
    });

    test('fetchDevices обновляет список устройств при успешном ответе', async () => {
        const mockDevice = {
            device_id: 'dev_100',
            name: 'Контроллер насоса',
            slave_id: 2,
            enabled: true,
            channels: [],
        };

        globalThis.fetch = async () => {
            return new Response(JSON.stringify({ devices: [mockDevice], count: 1 }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await useDeviceConfigStore.getState().fetchDevices();

        const state = useDeviceConfigStore.getState();
        assert.equal(state.devices.length, 1);
        assert.equal(state.devices[0].device_id, 'dev_100');
        assert.equal(state.isLoading, false);
        assert.equal(state.error, null);
    });

    test('fetchDevices пробрасывает ошибку и выставляет error при сбое API', async () => {
        globalThis.fetch = async () => {
            return new Response(JSON.stringify({ detail: 'Ошибка базы данных устройств' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await assert.rejects(
            async () => {
                await useDeviceConfigStore.getState().fetchDevices();
            },
            { status: 500 },
        );

        const state = useDeviceConfigStore.getState();
        assert.equal(state.isLoading, false);
        assert.equal(state.error, 'Ошибка базы данных устройств');
    });

    test('importConfigs обновляет состояние строго из ответа сервера', async () => {
        const imported = [
            {
                device_id: 'imported_1',
                name: 'Импортированное устройство',
                slave_id: 5,
                enabled: true,
                channels: [],
            },
        ];

        globalThis.fetch = async (url, options) => {
            assert.equal(options.method, 'POST');
            return new Response(JSON.stringify({ devices: imported, count: 1 }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await useDeviceConfigStore.getState().importConfigs(imported, true);

        const state = useDeviceConfigStore.getState();
        assert.equal(state.devices.length, 1);
        assert.equal(state.devices[0].device_id, 'imported_1');
    });

    test('setDevicesEnabled обновляет состояние и пробрасывает ошибку при сбое', async () => {
        let patchCalled = false;
        globalThis.fetch = async (url, options) => {
            if (options.method === 'PATCH') {
                patchCalled = true;
                const body = JSON.parse(options.body);
                assert.deepEqual(body.device_ids, ['dev_1']);
                assert.equal(body.enabled, false);

                return new Response(
                    JSON.stringify({
                        devices: [
                            {
                                device_id: 'dev_1',
                                name: 'Тест',
                                slave_id: 1,
                                enabled: false,
                                channels: [],
                            },
                        ],
                    }),
                    { status: 200, headers: { 'Content-Type': 'application/json' } },
                );
            }
            return new Response('Not found', { status: 404 });
        };

        await useDeviceConfigStore.getState().setDevicesEnabled(['dev_1'], false);
        assert.equal(patchCalled, true);
        assert.equal(useDeviceConfigStore.getState().devices[0].enabled, false);

        // Проверка сбоя сервера
        globalThis.fetch = async () => {
            return new Response(JSON.stringify({ detail: 'Не удалось сменить статус' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await assert.rejects(
            async () => {
                await useDeviceConfigStore.getState().toggleDeviceEnabled('dev_1', true);
            },
            { status: 500 },
        );

        assert.equal(useDeviceConfigStore.getState().error, 'Не удалось сменить статус');
    });

    test('updateDeviceConfig сохраняет изменения на бэкенде', async () => {
        const updated = {
            device_id: 'dev_1',
            name: 'Обновленное имя',
            slave_id: 1,
            enabled: true,
            channels: [],
        };

        globalThis.fetch = async (url, options) => {
            assert.equal(options.method, 'PUT');
            return new Response(JSON.stringify({ devices: [updated] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await useDeviceConfigStore.getState().updateDeviceConfig('dev_1', updated);

        const state = useDeviceConfigStore.getState();
        assert.equal(state.devices[0].name, 'Обновленное имя');
    });
});

describe('Zustand useTwinConfigStore', () => {
    let originalFetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        useTwinConfigStore.getState().reset();
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    test('fetchTwins корректно сохраняет пустой массив [] при отсутствии двойников на сервере', async () => {
        useTwinConfigStore.getState().setTwins([
            {
                schema_version: '2.0',
                twin_id: 'old_twin',
                name: 'Старый двойник',
                dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
                type: 'equipment',
                telemetry: [],
                properties: { desired: {}, reported: {} },
                components: {},
                relationships: [],
            },
        ]);
        assert.equal(useTwinConfigStore.getState().twins.length, 1);

        globalThis.fetch = async () => {
            return new Response(JSON.stringify({ twins: [] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await useTwinConfigStore.getState().fetchTwins();

        const state = useTwinConfigStore.getState();
        assert.equal(state.twins.length, 0);
        assert.equal(state.isLoading, false);
        assert.equal(state.error, null);
    });

    test('importTwins, upsertTwin и deleteTwin обновляют стейт из ответа сервера', async () => {
        const twinA = {
            schema_version: '2.0',
            twin_id: 'twin_A',
            name: 'Двойник А',
            dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
            type: 'equipment',
            telemetry: [],
            properties: { desired: {}, reported: {} },
            components: {},
            relationships: [],
        };
        const twinB = {
            schema_version: '2.0',
            twin_id: 'twin_B',
            name: 'Двойник Б',
            dtdl_model_id: 'dtmi:miniscada:models:tank;2',
            type: 'tank',
            telemetry: [],
            properties: { desired: {}, reported: {} },
            components: {},
            relationships: [],
        };

        // 1. Импорт
        globalThis.fetch = async (url, options) => {
            assert.equal(options.method, 'POST');
            return new Response(JSON.stringify({ twins: [twinA] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };
        await useTwinConfigStore.getState().importTwins([twinA], true);
        assert.equal(useTwinConfigStore.getState().twins.length, 1);

        // 2. Upsert
        globalThis.fetch = async (url, options) => {
            assert.equal(options.method, 'PUT');
            return new Response(JSON.stringify({ twins: [twinA, twinB] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };
        await useTwinConfigStore.getState().upsertTwin('twin_B', twinB);
        assert.equal(useTwinConfigStore.getState().twins.length, 2);

        // 3. Delete
        globalThis.fetch = async (url, options) => {
            assert.equal(options.method, 'DELETE');
            return new Response(JSON.stringify({ twins: [twinA] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        };
        await useTwinConfigStore.getState().deleteTwin('twin_B');
        assert.equal(useTwinConfigStore.getState().twins.length, 1);
        assert.equal(useTwinConfigStore.getState().twins[0].twin_id, 'twin_A');
    });

    test('upsertTwin пробрасывает ошибку сервера и фиксирует ее в error', async () => {
        globalThis.fetch = async () => {
            return new Response(JSON.stringify({ detail: 'Невалидная схема двойника' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        const twin = {
            schema_version: '2.0',
            twin_id: 'bad_twin',
            name: 'Плохой',
            dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
            type: 'unknown',
            telemetry: [],
            properties: { desired: {}, reported: {} },
            components: {},
            relationships: [],
        };

        await assert.rejects(
            async () => {
                await useTwinConfigStore.getState().upsertTwin('bad_twin', twin);
            },
            { status: 400 },
        );

        assert.equal(useTwinConfigStore.getState().error, 'Невалидная схема двойника');
    });
});

describe('useDashboardStore (3.4)', () => {
    test('addChart генерирует валидный UUID и setDashboard(null) сбрасывает настройки', () => {
        useDashboardStore.getState().reset();

        useDashboardStore.getState().addChart({
            device_id: 'dev_1',
            channel_id: 'ch_1',
            channel_type: 'AI',
            custom_title: 'Давление',
        });

        const state = useDashboardStore.getState();
        assert.equal(state.charts.length, 1);
        // Проверяем, что сгенерирован валидный UUID (8-4-4-4-12)
        const uuidRegex =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        assert.ok(uuidRegex.test(state.charts[0].id));

        // Вызываем setDashboard(null) — должен сработать сброс
        useDashboardStore.getState().setHistoryWindow(60);
        assert.equal(useDashboardStore.getState().history_window_minutes, 60);

        useDashboardStore.getState().setDashboard(null);
        const resetState = useDashboardStore.getState();
        assert.equal(resetState.history_window_minutes, 15);
        assert.equal(resetState.charts.length, 0);
    });
});
