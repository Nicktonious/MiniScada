import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { useTelemetryStore } from '../store/useTelemetryStore.ts';
import { SSEClient } from '../api/SSEClient.ts';
import { TelemetryHandler } from '../services/TelemetryHandler.ts';

describe('Zustand useTelemetryStore', () => {
    beforeEach(() => {
        useTelemetryStore.getState().reset();
    });

    test('setConnectionStatus обновляет флаг isConnected', () => {
        assert.equal(useTelemetryStore.getState().isConnected, false);

        useTelemetryStore.getState().setConnectionStatus(true);
        assert.equal(useTelemetryStore.getState().isConnected, true);

        useTelemetryStore.getState().setConnectionStatus(false);
        assert.equal(useTelemetryStore.getState().isConnected, false);
    });

    test('updateTelemetry корректно парсит композитный срез ModbusPoller', () => {
        const mockComposite = {
            timestamp: '2026-10-16T12:00:00.000Z',
            poll_interval_s: 5.0,
            devices: {
                dev_combo: {
                    device_id: 'dev_combo',
                    name: 'Combo Module',
                    status: 'ONLINE',
                    is_online: true,
                    endpoint: '127.0.0.1:5020',
                    channels: {
                        di_sensor: {
                            channel_id: 'di_sensor',
                            name: 'Sensor 1',
                            type: 'DI',
                            raw_value: 1,
                            value: true,
                            quality: 'GOOD',
                        },
                        ai_pressure: {
                            channel_id: 'ai_pressure',
                            name: 'Pressure',
                            type: 'AI',
                            raw_value: 2000,
                            value: 6.0,
                            unit: 'bar',
                            k: 0.005,
                            b: -4.0,
                            quality: 'GOOD',
                        },
                    },
                },
            },
        };

        useTelemetryStore.getState().updateTelemetry(mockComposite);

        const state = useTelemetryStore.getState();
        assert.equal(state.lastPollTimestamp, '2026-10-16T12:00:00.000Z');

        // Проверка устройства
        assert.ok(state.devices['dev_combo']);
        assert.equal(state.devices['dev_combo'].is_online, true);
        assert.equal(state.devices['dev_combo'].status, 'ONLINE');

        // Проверка каналов
        const di = state.channels['di_sensor'];
        assert.ok(di);
        assert.equal(di.value, true);
        assert.equal(di.quality, 'GOOD');

        const ai = state.channels['ai_pressure'];
        assert.ok(ai);
        assert.equal(ai.value, 6.0);
        assert.equal(ai.unit, 'bar');
    });

    test('updateTelemetry точечно обновляет только измененные каналы', () => {
        // 1. Первый пакет
        useTelemetryStore.getState().updateTelemetry({
            devices: {
                d1: {
                    channels: {
                        ch1: { channel_id: 'ch1', value: 10 },
                        ch2: { channel_id: 'ch2', value: 20 },
                    },
                },
            },
        });

        const refCh2Before = useTelemetryStore.getState().channels['ch2'];

        // 2. Второй пакет обновляет только ch1
        useTelemetryStore.getState().updateTelemetry({
            devices: {
                d1: {
                    channels: {
                        ch1: { channel_id: 'ch1', value: 15 },
                    },
                },
            },
        });

        const state = useTelemetryStore.getState();
        assert.equal(state.channels['ch1'].value, 15);
        assert.equal(state.channels['ch2'].value, 20);
        // Проверка неизменности ссылки для ch2 (атомарность селектора)
        assert.strictEqual(state.channels['ch2'], refCh2Before);
    });

    test('updateTelemetry корректно обновляет статус устройства без каналов', () => {
        // Начальное состояние: устройство в сети
        useTelemetryStore.getState().updateTelemetry({
            devices: {
                dev_1: {
                    device_id: 'dev_1',
                    is_online: true,
                    status: 'ONLINE',
                    channels: {
                        c1: { channel_id: 'c1', value: 100 },
                    },
                },
            },
        });

        assert.equal(useTelemetryStore.getState().devices['dev_1']?.is_online, true);
        assert.equal(useTelemetryStore.getState().devices['dev_1']?.status, 'ONLINE');
        const refC1 = useTelemetryStore.getState().channels['c1'];

        // Пакет без каналов, сообщающий об ошибке связи устройства
        useTelemetryStore.getState().updateTelemetry({
            devices: {
                dev_1: {
                    device_id: 'dev_1',
                    is_online: false,
                    status: 'COMM_ERROR',
                },
            },
        });

        const state = useTelemetryStore.getState();
        assert.equal(state.devices['dev_1']?.is_online, false);
        assert.equal(state.devices['dev_1']?.status, 'COMM_ERROR');
        // Канал c1 не изменился — ссылка сохранена
        assert.strictEqual(state.channels['c1'], refC1);
    });
});

describe('SSEClient & TelemetryHandler', () => {
    // Мок нативного EventSource
    class MockEventSource {
        static CLOSED = 2;
        static OPEN = 1;
        static CONNECTING = 0;

        constructor(url) {
            this.url = url;
            this.readyState = MockEventSource.CONNECTING;
            this.onopen = null;
            this.onmessage = null;
            this.onerror = null;
            this.customListeners = new Map();

            // Симулируем асинхронное открытие
            setTimeout(() => {
                this.readyState = MockEventSource.OPEN;
                if (this.onopen) this.onopen({ type: 'open' });
            }, 10);
        }

        addEventListener(event, callback) {
            if (!this.customListeners.has(event)) {
                this.customListeners.set(event, new Set());
            }
            this.customListeners.get(event).add(callback);
        }

        simulateMessage(data, eventType = 'message') {
            const evt = {
                data: typeof data === 'string' ? data : JSON.stringify(data),
                type: eventType,
            };
            if (eventType === 'message' && this.onmessage) {
                this.onmessage(evt);
            } else if (this.customListeners.has(eventType)) {
                this.customListeners.get(eventType).forEach((cb) => cb(evt));
            }
        }

        simulateError() {
            this.readyState = MockEventSource.CLOSED;
            if (this.onerror) {
                this.onerror({ type: 'error' });
            }
        }

        close() {
            this.readyState = MockEventSource.CLOSED;
        }
    }

    let originalEventSource;

    beforeEach(() => {
        useTelemetryStore.getState().reset();
        originalEventSource = globalThis.EventSource;
        globalThis.EventSource = MockEventSource;
    });

    afterEach(() => {
        globalThis.EventSource = originalEventSource;
    });

    test('SSEClient подключается и вызывает open/message слушателей', (t, done) => {
        const client = new SSEClient('http://test/events');
        let opened = false;

        client.addEventListener('open', () => {
            opened = true;
        });

        client.addEventListener('message', (e) => {
            assert.equal(opened, true);
            assert.equal(e.data, 'hello');
            client.disconnect();
            done();
        });

        client.connect();

        setTimeout(() => {
            client.eventSource.simulateMessage('hello');
        }, 20);
    });

    test('TelemetryHandler связывает события SSE с Zustand useTelemetryStore', (t, done) => {
        const handler = new TelemetryHandler('http://test/events');
        handler.start();

        setTimeout(() => {
            // Проверяем, что onOpen установил isConnected = true
            assert.equal(useTelemetryStore.getState().isConnected, true);

            // Имитируем отправку пакета телеметрии
            const testTelemetry = {
                timestamp: '2026-10-16T12:05:00Z',
                devices: {
                    test_dev: {
                        status: 'ONLINE',
                        channels: {
                            temp_1: { channel_id: 'temp_1', value: 42.5, unit: '°C' },
                        },
                    },
                },
            };

            handler.client.eventSource.simulateMessage(testTelemetry);

            const store = useTelemetryStore.getState();
            assert.ok(store.channels['temp_1']);
            assert.equal(store.channels['temp_1'].value, 42.5);

            // Имитируем ошибку сети -> isConnected = false
            handler.client.eventSource.simulateError();
            assert.equal(useTelemetryStore.getState().isConnected, false);

            handler.stop();
            done();
        }, 25);
    });

    test('Событие отключения Modbus устройства переводит его в оффлайн (COMM_ERROR)', () => {
        // 1. Устройство изначально онлайн
        useTelemetryStore.getState().updateTelemetry({
            timestamp: '2026-10-16T12:00:00Z',
            devices: {
                dev_1: {
                    device_id: 'dev_1',
                    name: 'Device 1',
                    status: 'ONLINE',
                    is_online: true,
                    channels: {
                        ch1: { channel_id: 'ch1', value: 10, quality: 'GOOD' },
                    },
                },
            },
        });

        let state = useTelemetryStore.getState();
        assert.equal(state.devices['dev_1'].is_online, true);
        assert.equal(state.devices['dev_1'].status, 'ONLINE');

        // 2. Modbus-источник упал -> бэкенд прислал статус COMM_ERROR и quality COMM_FAILURE
        useTelemetryStore.getState().updateTelemetry({
            timestamp: '2026-10-16T12:00:05Z',
            devices: {
                dev_1: {
                    device_id: 'dev_1',
                    name: 'Device 1',
                    status: 'COMM_ERROR',
                    is_online: false,
                    channels: {
                        ch1: { channel_id: 'ch1', value: null, quality: 'COMM_FAILURE' },
                    },
                },
            },
        });

        state = useTelemetryStore.getState();
        assert.equal(state.devices['dev_1'].is_online, false);
        assert.equal(state.devices['dev_1'].status, 'COMM_ERROR');
        assert.equal(state.channels['ch1'].quality, 'COMM_FAILURE');
    });
});
