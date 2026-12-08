import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    FilterEngine,
    TextSearchCriteria,
    SelectCriteria,
    CustomPredicateCriteria,
} from '../utils/filtering/index.ts';
import { createDeviceFilterEngine } from '../features/devices/utils/deviceFilterEngine.ts';
import { createTwinFilterEngine } from '../features/twins/utils/twinFilterEngine.ts';
import { createChannelFilterEngine } from '../features/channels/utils/channelFilterEngine.ts';
import { FILTER_ALL } from '../constants/filters.ts';

describe('FilterEngine OOP Architecture & Criteria', () => {
    const items = [
        { id: '1', name: 'Alpha Sensor', status: 'ACTIVE', score: 10 },
        { id: '2', name: 'Beta Valve', status: 'DISABLED', score: 25 },
        { id: '3', name: 'Gamma Pump', status: 'ACTIVE', score: 50 },
    ];

    test('FilterEngine: пустой стейт фильтрации возвращает все элементы без изменений', () => {
        const engine = new FilterEngine();
        engine.register(
            new TextSearchCriteria('search', 'Поиск', (item) => [item.name, item.id]),
        );
        engine.register(
            new SelectCriteria('status', 'Статус', [], (item) => item.status),
        );

        const defaults = engine.getDefaultValues();
        assert.deepEqual(defaults, { search: '', status: FILTER_ALL });

        const result = engine.apply(items, defaults);
        assert.equal(result.length, 3);
        assert.equal(engine.getActiveNonSearchCount(defaults), 0);
        assert.equal(engine.getTotalActiveCount(defaults), 0);
        assert.equal(engine.hasActiveFilters(defaults), false);
    });

    test('TextSearchCriteria: нечувствительный к регистру поиск по полям объекта', () => {
        const engine = new FilterEngine();
        engine.register(
            new TextSearchCriteria('search', 'Поиск', (item) => [item.name, item.id]),
        );

        const res1 = engine.apply(items, { search: 'valve' });
        assert.equal(res1.length, 1);
        assert.equal(res1[0].name, 'Beta Valve');

        const res2 = engine.apply(items, { search: '3' });
        assert.equal(res2.length, 1);
        assert.equal(res2[0].name, 'Gamma Pump');

        assert.equal(engine.getTotalActiveCount({ search: 'valve' }), 1);
        assert.equal(engine.getActiveNonSearchCount({ search: 'valve' }), 0);
    });

    test('SelectCriteria: отбор элементов по дискретному значению', () => {
        const engine = new FilterEngine();
        engine.register(
            new SelectCriteria('status', 'Статус', [], (item) => item.status),
        );

        const activeResult = engine.apply(items, { status: 'ACTIVE' });
        assert.equal(activeResult.length, 2);
        assert.equal(activeResult[0].name, 'Alpha Sensor');
        assert.equal(activeResult[1].name, 'Gamma Pump');

        const disabledResult = engine.apply(items, { status: 'DISABLED' });
        assert.equal(disabledResult.length, 1);
        assert.equal(disabledResult[0].name, 'Beta Valve');

        assert.equal(engine.getActiveNonSearchCount({ status: 'ACTIVE' }), 1);
        assert.equal(engine.hasActiveFilters({ status: 'ACTIVE' }), true);
    });

    test('CustomPredicateCriteria: фильтрация по произвольному предикату (числовые пороги)', () => {
        const engine = new FilterEngine();
        engine.register(
            new CustomPredicateCriteria(
                'minScore',
                'Минимальный счет',
                'select',
                0,
                (item, minVal) => item.score >= minVal,
            ),
        );

        const res = engine.apply(items, { minScore: 20 });
        assert.equal(res.length, 2);
        assert.equal(res[0].name, 'Beta Valve');
        assert.equal(res[1].name, 'Gamma Pump');
    });

    test('createDeviceFilterEngine: проверяет фильтрацию устройств по тексту и статусу активности', () => {
        const engine = createDeviceFilterEngine();
        const mockDevs = [
            {
                device_id: 'dev_heat',
                name: 'Отопительный котел',
                tcp: { host: '192.168.1.100', port: 502 },
                enabled: true,
                channels: [],
            },
            {
                device_id: 'dev_pump',
                name: 'Дренажный насос',
                tcp: { host: '192.168.1.101', port: 502 },
                enabled: false,
                channels: [],
            },
        ];

        // Поиск по IP
        const searchIp = engine.apply(mockDevs, { search: '1.101', status: FILTER_ALL });
        assert.equal(searchIp.length, 1);
        assert.equal(searchIp[0].device_id, 'dev_pump');

        // Фильтр по статусу
        const activeOnly = engine.apply(mockDevs, { search: '', status: 'ACTIVE' });
        assert.equal(activeOnly.length, 1);
        assert.equal(activeOnly[0].device_id, 'dev_heat');
    });

    test('createTwinFilterEngine: проверяет фильтрацию цифровых двойников по типу и вложенным каналам', () => {
        const engine = createTwinFilterEngine();
        const mockTwins = [
            {
                twin_id: 'twin_1',
                name: 'Основной насос',
                type: 'pump',
                telemetry: [{ name: 'flow', binding: { device_id: 'd1', channel_id: 'ch_flow_1' } }],
            },
            {
                twin_id: 'twin_2',
                name: 'Задвижка подачи',
                type: 'valve',
                telemetry: [{ name: 'pos', binding: { device_id: 'd2', channel_id: 'ch_pos_1' } }],
            },
        ];

        // Фильтр по типу
        const pumpOnly = engine.apply(mockTwins, { search: '', twinType: 'pump' });
        assert.equal(pumpOnly.length, 1);
        assert.equal(pumpOnly[0].name, 'Основной насос');

        // Поиск по привязанному каналу
        const chSearch = engine.apply(mockTwins, { search: 'ch_pos_1', twinType: FILTER_ALL });
        assert.equal(chSearch.length, 1);
        assert.equal(chSearch[0].twin_id, 'twin_2');
    });

    test('createChannelFilterEngine: фильтрация каналов по типу, источнику и статусу связи', () => {
        const mockDevs = [
            { device_id: 'dev_1', name: 'Контроллер 1' },
            { device_id: 'dev_2', name: 'Контроллер 2' },
        ];
        const engine = createChannelFilterEngine(mockDevs);

        const mockChannels = [
            {
                device: mockDevs[0],
                channel: { channel_id: 'di_1', name: 'Датчик протечки', type: 'DI' },
                isConfigEnabled: true,
                isOnline: true,
            },
            {
                device: mockDevs[1],
                channel: { channel_id: 'ai_1', name: 'Давление пара', type: 'AI' },
                isConfigEnabled: true,
                isOnline: false,
            },
        ];

        // Фильтр по источнику
        const dev1Only = engine.apply(mockChannels, {
            search: '',
            source: 'dev_1',
            type: FILTER_ALL,
            status: FILTER_ALL,
            groupBy: 'none',
        });
        assert.equal(dev1Only.length, 1);
        assert.equal(dev1Only[0].channel.channel_id, 'di_1');

        // Фильтр по статусу online
        const onlineOnly = engine.apply(mockChannels, {
            search: '',
            source: FILTER_ALL,
            type: FILTER_ALL,
            status: 'online',
            groupBy: 'none',
        });
        assert.equal(onlineOnly.length, 1);
        assert.equal(onlineOnly[0].channel.channel_id, 'di_1');
    });
});
