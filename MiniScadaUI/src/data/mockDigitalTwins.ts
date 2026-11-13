import type { IDigitalTwin } from '../types/digitalTwin.ts';

/**
 * Начальные конфигурации цифровых двойников DTDL v2.0 для демонстрации и работы в оффлайн-режиме.
 */
export const initialDigitalTwins: readonly IDigitalTwin[] = [
    {
        schema_version: '2.0',
        twin_id: 'pump_station_1',
        name: 'Насосная станция подачи №1',
        dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
        type: 'equipment',
        description: 'Главный агрегат подачи теплоносителя (объединяет сигналы МВ-01 и МВ-03)',
        telemetry: [
            {
                name: 'run_status',
                label: 'Статус работы основного насоса',
                schema: 'boolean',
                binding: {
                    device_id: 'io_module_combo_01',
                    channel_id: 'di_pump_run_status',
                },
            },
            {
                name: 'discharge_pressure',
                label: 'Давление в напорной магистрали',
                schema: 'double',
                unit: 'bar',
                binding: {
                    device_id: 'io_module_combo_01',
                    channel_id: 'ai_pipe_pressure',
                },
            },
            {
                name: 'pump1_ready',
                label: 'Готовность контура №1',
                schema: 'boolean',
                binding: {
                    device_id: 'pump_ctrl_module_03',
                    channel_id: 'di_pump1_ready',
                },
            },
        ],
        properties: {
            desired: {
                pump1_cmd: { value: false, schema: 'boolean' },
                location: { value: 'Цех водоподготовки, сектор А', schema: 'string' },
                maintenance_interval_hours: { value: 5000, schema: 'integer', unit: 'h' },
                max_pressure_bar: { value: 16.0, schema: 'double', unit: 'bar' },
            },
            reported: {
                pump1_cmd: {
                    value: false,
                    schema: 'boolean',
                    binding: {
                        device_id: 'pump_ctrl_module_03',
                        channel_id: 'do_pump1_run',
                    },
                },
                location: { value: 'Цех водоподготовки, сектор А', schema: 'string' },
                maintenance_interval_hours: { value: 5000, schema: 'integer', unit: 'h' },
                max_pressure_bar: { value: 16.0, schema: 'double', unit: 'bar' },
            },
        },
        components: {},
        relationships: [
            {
                name: 'feeds_into',
                target_twin_id: 'thermal_exchange_unit_1',
                properties: {},
            },
        ],
    },
    {
        schema_version: '2.0',
        twin_id: 'thermal_exchange_unit_1',
        name: 'Теплообменный контур ТО-01',
        dtdl_model_id: 'dtmi:miniscada:models:tank;2',
        type: 'tank',
        description: 'Контур подогрева магистрали с контролем перепада температур и давления',
        telemetry: [
            {
                name: 'inlet_temperature',
                label: 'Температура на входе ТО',
                schema: 'double',
                unit: 'degC',
                binding: {
                    device_id: 'temp_module_02',
                    channel_id: 'ai_temp_inlet',
                },
            },
            {
                name: 'outlet_temperature',
                label: 'Температура на выходе ТО',
                schema: 'double',
                unit: 'degC',
                binding: {
                    device_id: 'temp_module_02',
                    channel_id: 'ai_temp_outlet',
                },
            },
            {
                name: 'line_pressure',
                label: 'Входное давление магистрали',
                schema: 'double',
                unit: 'bar',
                binding: {
                    device_id: 'io_module_combo_01',
                    channel_id: 'ai_pipe_pressure',
                },
            },
        ],
        properties: {
            desired: {
                location: { value: 'Тепловой пункт №1', schema: 'string' },
                max_temp_c: { value: 120.0, schema: 'double', unit: 'degC' },
                volume_m3: { value: 25.0, schema: 'double', unit: 'm3' },
            },
            reported: {
                location: { value: 'Тепловой пункт №1', schema: 'string' },
                max_temp_c: { value: 120.0, schema: 'double', unit: 'degC' },
                volume_m3: { value: 25.0, schema: 'double', unit: 'm3' },
            },
        },
        components: {},
        relationships: [
            {
                name: 'consumes_from',
                target_twin_id: 'pump_station_1',
                properties: {},
            },
        ],
    },
];
