import type { IDigitalTwin } from '../types/digitalTwin.ts';

/**
 * Начальные конфигурации цифровых двойников для демонстрации и работы в оффлайн-режиме.
 */
export const initialDigitalTwins: readonly IDigitalTwin[] = [
    {
        schema_version: '1.0',
        twin_id: 'pump_station_1',
        name: 'Насосная станция подачи №1',
        type: 'equipment',
        description: 'Главный агрегат подачи теплоносителя (объединяет сигналы МВ-01 и МВ-03)',
        properties: {
            max_pressure_bar: '16.0',
            maintenance_interval_hours: '5000',
            location: 'Цех водоподготовки, сектор А',
        },
        channels: [
            {
                role: 'run_status',
                device_id: 'io_module_combo_01',
                channel_id: 'di_pump_run_status',
                label: 'Статус работы основного насоса',
                meta: {
                    group: 'Состояние',
                    critical: 'true',
                },
            },
            {
                role: 'discharge_pressure',
                device_id: 'io_module_combo_01',
                channel_id: 'ai_pipe_pressure',
                label: 'Давление в напорной магистрали',
                meta: {
                    group: 'Гидравлика',
                    nominal: '6.5 bar',
                },
            },
            {
                role: 'pump1_ready',
                device_id: 'pump_ctrl_module_03',
                channel_id: 'di_pump1_ready',
                label: 'Готовность контура №1',
                meta: {
                    group: 'Блокировки',
                },
            },
            {
                role: 'pump1_cmd',
                device_id: 'pump_ctrl_module_03',
                channel_id: 'do_pump1_run',
                label: 'Команда пуска насоса №1',
                meta: {
                    group: 'Управление',
                },
            },
        ],
        relations: [
            {
                relation_type: 'feeds_into',
                target_twin_id: 'thermal_exchange_unit_1',
            },
        ],
    },
    {
        schema_version: '1.0',
        twin_id: 'thermal_exchange_unit_1',
        name: 'Теплообменный контур ТО-01',
        type: 'tank',
        description: 'Контур подогрева магистрали с контролем перепада температур и давления',
        properties: {
            max_temp_c: '120.0',
            volume_m3: '25.0',
            location: 'Тепловой пункт №1',
        },
        channels: [
            {
                role: 'inlet_temperature',
                device_id: 'temp_module_02',
                channel_id: 'ai_temp_inlet',
                label: 'Температура на входе ТО',
                meta: {
                    group: 'Термометрия',
                    sensor: 'ТХА-01',
                },
            },
            {
                role: 'outlet_temperature',
                device_id: 'temp_module_02',
                channel_id: 'ai_temp_outlet',
                label: 'Температура на выходе ТО',
                meta: {
                    group: 'Термометрия',
                    sensor: 'ТХА-02',
                },
            },
            {
                role: 'line_pressure',
                device_id: 'io_module_combo_01',
                channel_id: 'ai_pipe_pressure',
                label: 'Входное давление магистрали',
                meta: {
                    group: 'Гидравлика',
                },
            },
        ],
        relations: [
            {
                relation_type: 'consumes_from',
                target_twin_id: 'pump_station_1',
            },
        ],
    },
];
