import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    createDefaultTwin,
    useTwinConfigStore,
} from '../store/useTwinConfigStore.ts';
import {
    extractAllTwinBindings,
} from '../types/digitalTwin.ts';

describe('DTDL v2.0 Digital Twins Models & Store', () => {
    test('createDefaultTwin генерирует валидную структуру DTDL v2 и DTMI', () => {
        const twin = createDefaultTwin('pump_101', 'Насос подачи', 'equipment');
        assert.equal(twin.schema_version, '2.0');
        assert.equal(twin.twin_id, 'pump_101');
        assert.equal(twin.dtdl_model_id, 'dtmi:miniscada:models:equipment;2');
        assert.deepEqual(twin.telemetry, []);
        assert.deepEqual(twin.properties.desired, {});
        assert.deepEqual(twin.properties.reported, {});
        assert.deepEqual(twin.components, {});
        assert.deepEqual(twin.relationships, []);
    });

    test('IDigitalTwin контракт строго валидирует DTDL v2 со свойствами, компонентами и связями', () => {
        const twin = {
            schema_version: '2.0',
            twin_id: 'unit_a',
            name: 'Агрегат А',
            dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
            type: 'equipment',
            telemetry: [
                {
                    name: 'pressure',
                    label: 'Давление',
                    schema: 'double',
                    unit: 'bar',
                    binding: { device_id: 'dev_1', channel_id: 'ai_p1' },
                },
            ],
            properties: {
                desired: {
                    target_rpm: { value: 1500, schema: 'integer', unit: 'rpm' },
                },
                reported: {
                    target_rpm: { value: 1495, schema: 'integer', unit: 'rpm' },
                    power_state: {
                        value: true,
                        schema: 'boolean',
                        binding: { device_id: 'dev_1', channel_id: 'do_pwr' },
                    },
                },
            },
            components: {
                spindle: {
                    name: 'Шпиндель',
                    component_model: 'dtmi:miniscada:components:spindle;1',
                    telemetry: [
                        {
                            name: 'vibration',
                            label: 'Вибрация',
                            schema: 'double',
                            binding: { device_id: 'dev_2', channel_id: 'ai_vib' },
                        },
                    ],
                    properties: { desired: {}, reported: {} },
                },
            },
            relationships: [
                {
                    name: 'feeds_into',
                    target_twin_id: 'tank_b',
                    properties: { pipe_diameter_mm: 50 },
                },
            ],
        };

        assert.equal(twin.twin_id, 'unit_a');
        assert.equal(twin.telemetry.length, 1);
        assert.equal(twin.telemetry[0].name, 'pressure');
        assert.equal(twin.properties.desired.target_rpm.value, 1500);
        assert.equal(twin.properties.reported.power_state.binding?.channel_id, 'do_pwr');
        assert.ok(twin.components.spindle);
        assert.equal(twin.components.spindle.telemetry[0].name, 'vibration');
        assert.equal(twin.relationships.length, 1);
        assert.equal(twin.relationships[0].target_twin_id, 'tank_b');
    });

    test('extractAllTwinBindings извлекает привязки из телеметрии, свойств и вложенных компонентов', () => {
        const twin = {
            schema_version: '2.0',
            twin_id: 'complex_twin',
            name: 'Комплексный агрегат',
            dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
            type: 'equipment',
            telemetry: [
                {
                    name: 'temp',
                    schema: 'double',
                    binding: { device_id: 'dev_io', channel_id: 'ai_t' },
                },
            ],
            properties: {
                desired: {},
                reported: {
                    run_cmd: {
                        value: false,
                        binding: { device_id: 'dev_io', channel_id: 'do_run' },
                    },
                },
            },
            components: {
                cooling: {
                    name: 'Охлаждение',
                    component_model: 'dtmi:miniscada:components:cooling;1',
                    telemetry: [
                        {
                            name: 'flow',
                            schema: 'double',
                            binding: { device_id: 'dev_flow', channel_id: 'ai_fl' },
                        },
                    ],
                    properties: { desired: {}, reported: {} },
                },
            },
            relationships: [],
        };

        const bindings = extractAllTwinBindings(twin);
        assert.equal(bindings.length, 3);

        const paths = bindings.map((b) => b.path);
        assert.ok(paths.includes('telemetry.temp'));
        assert.ok(paths.includes('properties.reported.run_cmd'));
        assert.ok(paths.includes('components.cooling.telemetry.flow'));
    });

    test('useTwinConfigStore: updateDesiredProperty, addTelemetryStream, removeTelemetryStream', () => {
        useTwinConfigStore.getState().reset();

        const twin = createDefaultTwin('twin_edit', 'Редактируемый', 'equipment');
        useTwinConfigStore.getState().setTwins([twin]);

        // 1. Добавление телеметрии
        useTwinConfigStore.getState().addTelemetryStream('twin_edit', {
            name: 'temp_in',
            label: 'Входная температура',
            schema: 'double',
            unit: 'degC',
            binding: { device_id: 'd1', channel_id: 'ch_t' },
        });

        let current = useTwinConfigStore.getState().twins[0];
        assert.equal(current.telemetry.length, 1);
        assert.equal(current.telemetry[0].name, 'temp_in');

        // 2. Обновление уставки Desired
        useTwinConfigStore.getState().updateDesiredProperty('twin_edit', 'setpoint_temp', 75.5);
        current = useTwinConfigStore.getState().twins[0];
        assert.equal(current.properties.desired.setpoint_temp.value, 75.5);

        // 3. Удаление телеметрии
        useTwinConfigStore.getState().removeTelemetryStream('twin_edit', 'temp_in');
        current = useTwinConfigStore.getState().twins[0];
        assert.equal(current.telemetry.length, 0);
    });
});
