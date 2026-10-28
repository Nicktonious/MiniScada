/**
 * Тестовые конфигурации устройств и их начальные рантайм-состояния.
 * Полностью соответствуют интерфейсам IDeviceConfig и IDeviceState из src/types.
 */

/** @type {import('../types').IDeviceConfig[]} */
export const initialDevices = [
    {
        schema_version: '1.0',
        device_id: 'io_module_combo_01',
        name: 'Комбинированный модуль ввода-вывода МВ-01',
        description: 'Модуль телемеханики (1 DI, 1 DO, 1 AI с калибровкой y = k*x + b)',
        slave_id: 1,
        connection: {
            type: 'tcp',
            tcp: {
                host: '127.0.0.1',
                port: 5020,
                timeout_ms: 2000,
            },
        },
        polling: {
            enabled: true,
            poll_interval_ms: 500,
            coefficients_poll_interval_ms: 30000,
            max_retries: 3,
        },
        channels: [
            {
                channel_id: 'di_pump_run_status',
                name: 'Состояние работы насоса',
                type: 'DI',
                modbus: {
                    table: 'discrete_inputs',
                    address: 0,
                    data_type: 'bool',
                },
                simulation: {
                    pattern: 'toggle',
                    initial_value: true,
                    toggle_interval_seconds: 10.0,
                },
            },
            {
                channel_id: 'do_pump_start_relay',
                name: 'Реле пуска насоса',
                type: 'DO',
                modbus: {
                    table: 'coils',
                    address: 0,
                    data_type: 'bool',
                },
                simulation: {
                    pattern: 'constant',
                    initial_value: false,
                },
            },
            {
                channel_id: 'ai_pipe_pressure',
                name: 'Давление в напорной магистрали',
                type: 'AI',
                modbus: {
                    table: 'input_registers',
                    address: 0,
                    data_type: 'uint16',
                },
                physical_range: {
                    min_val: 0.0,
                    max_val: 16.0,
                    unit: 'bar',
                    raw_min: 800,
                    raw_max: 4000,
                },
                coefficients: {
                    k: {
                        table: 'holding_registers',
                        address: 100,
                        data_type: 'float32',
                        default_value: 0.005,
                        description: 'Наклон k',
                    },
                    b: {
                        table: 'holding_registers',
                        address: 102,
                        data_type: 'float32',
                        default_value: -4.0,
                        description: 'Смещение нуля b',
                    },
                },
                simulation: {
                    pattern: 'sine',
                    period_seconds: 15.0,
                    noise_amplitude: 0.1,
                    initial_value: 6.25,
                },
            },
        ],
    },
    {
        schema_version: '1.0',
        device_id: 'temp_module_02',
        name: 'Модуль термопар МВ-02',
        description: 'Модуль контроля температуры (2 AI канала)',
        slave_id: 2,
        connection: {
            type: 'tcp',
            tcp: {
                host: '127.0.0.1',
                port: 5020,
                timeout_ms: 2000,
            },
        },
        polling: {
            enabled: true,
            poll_interval_ms: 500,
            coefficients_poll_interval_ms: 30000,
            max_retries: 3,
        },
        channels: [
            {
                channel_id: 'ai_temp_inlet',
                name: 'Температура теплоносителя на входе',
                type: 'AI',
                modbus: {
                    table: 'input_registers',
                    address: 0,
                    data_type: 'uint16',
                },
                physical_range: {
                    min_val: 0.0,
                    max_val: 100.0,
                    unit: '°C',
                    raw_min: 0,
                    raw_max: 4000,
                },
                coefficients: {
                    k: {
                        table: 'holding_registers',
                        address: 100,
                        data_type: 'float32',
                        default_value: 0.025,
                        description: 'Наклон k',
                    },
                    b: {
                        table: 'holding_registers',
                        address: 102,
                        data_type: 'float32',
                        default_value: 0.0,
                        description: 'Смещение нуля b',
                    },
                },
                simulation: {
                    pattern: 'random_walk',
                    initial_value: 45.3,
                    noise_amplitude: 0.2,
                },
            },
            {
                channel_id: 'ai_temp_outlet',
                name: 'Температура теплоносителя на выходе',
                type: 'AI',
                modbus: {
                    table: 'input_registers',
                    address: 1,
                    data_type: 'uint16',
                },
                physical_range: {
                    min_val: 0.0,
                    max_val: 150.0,
                    unit: '°C',
                    raw_min: 0,
                    raw_max: 4000,
                },
                coefficients: {
                    k: {
                        table: 'holding_registers',
                        address: 104,
                        data_type: 'float32',
                        default_value: 0.0375,
                        description: 'Наклон k',
                    },
                    b: {
                        table: 'holding_registers',
                        address: 106,
                        data_type: 'float32',
                        default_value: 0.0,
                        description: 'Смещение нуля b',
                    },
                },
                simulation: {
                    pattern: 'sine',
                    period_seconds: 25.0,
                    noise_amplitude: 0.3,
                    initial_value: 74.8,
                },
            },
        ],
    },
    {
        schema_version: '1.0',
        device_id: 'pump_ctrl_module_03',
        name: 'Блок управления насосной станцией МВ-03',
        description: 'Модуль дискретных сигналов управления (2 DI, 2 DO)',
        slave_id: 3,
        connection: {
            type: 'rtu',
            rtu: {
                port: '/dev/ttyUSB0',
                baudrate: 9600,
                data_bits: 8,
                parity: 'N',
                stop_bits: 1,
                timeout_ms: 1000,
            },
        },
        polling: {
            enabled: true,
            poll_interval_ms: 500,
            coefficients_poll_interval_ms: 30000,
            max_retries: 3,
        },
        channels: [
            {
                channel_id: 'di_pump1_ready',
                name: 'Готовность насоса 1 к пуску',
                type: 'DI',
                modbus: {
                    table: 'discrete_inputs',
                    address: 0,
                    data_type: 'bool',
                },
                simulation: {
                    pattern: 'constant',
                    initial_value: true,
                },
            },
            {
                channel_id: 'di_pump2_ready',
                name: 'Готовность насоса 2 к пуску',
                type: 'DI',
                modbus: {
                    table: 'discrete_inputs',
                    address: 1,
                    data_type: 'bool',
                },
                simulation: {
                    pattern: 'toggle',
                    initial_value: false,
                    toggle_interval_seconds: 20.0,
                },
            },
            {
                channel_id: 'do_pump1_run',
                name: 'Пуск насоса 1',
                type: 'DO',
                modbus: {
                    table: 'coils',
                    address: 0,
                    data_type: 'bool',
                },
                simulation: {
                    pattern: 'constant',
                    initial_value: true,
                },
            },
            {
                channel_id: 'do_pump2_run',
                name: 'Пуск насоса 2',
                type: 'DO',
                modbus: {
                    table: 'coils',
                    address: 1,
                    data_type: 'bool',
                },
                simulation: {
                    pattern: 'constant',
                    initial_value: false,
                },
            },
        ],
    },
];

/** @type {Record<string, import('../types').IDeviceState>} */
export const initialDeviceStates = {
    io_module_combo_01: {
        device_id: 'io_module_combo_01',
        status: 'connected',
        is_online: true,
        last_poll_timestamp: new Date().toISOString(),
        channels: {
            di_pump_run_status: {
                channel_id: 'di_pump_run_status',
                type: 'DI',
                value: true,
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
            },
            do_pump_start_relay: {
                channel_id: 'do_pump_start_relay',
                type: 'DO',
                value: false,
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
            },
            ai_pipe_pressure: {
                channel_id: 'ai_pipe_pressure',
                type: 'AI',
                raw_value: 2050,
                engineering_value: 6.25,
                unit: 'bar',
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
                k: 0.005,
                b: -4.0,
            },
        },
    },
    temp_module_02: {
        device_id: 'temp_module_02',
        status: 'connected',
        is_online: true,
        last_poll_timestamp: new Date().toISOString(),
        channels: {
            ai_temp_inlet: {
                channel_id: 'ai_temp_inlet',
                type: 'AI',
                raw_value: 1812,
                engineering_value: 45.3,
                unit: '°C',
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
                k: 0.025,
                b: 0.0,
            },
            ai_temp_outlet: {
                channel_id: 'ai_temp_outlet',
                type: 'AI',
                raw_value: 1995,
                engineering_value: 74.8,
                unit: '°C',
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
                k: 0.0375,
                b: 0.0,
            },
        },
    },
    pump_ctrl_module_03: {
        device_id: 'pump_ctrl_module_03',
        status: 'connected',
        is_online: true,
        last_poll_timestamp: new Date().toISOString(),
        channels: {
            di_pump1_ready: {
                channel_id: 'di_pump1_ready',
                type: 'DI',
                value: true,
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
            },
            di_pump2_ready: {
                channel_id: 'di_pump2_ready',
                type: 'DI',
                value: false,
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
            },
            do_pump1_run: {
                channel_id: 'do_pump1_run',
                type: 'DO',
                value: true,
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
            },
            do_pump2_run: {
                channel_id: 'do_pump2_run',
                type: 'DO',
                value: false,
                quality: 'GOOD',
                timestamp: new Date().toISOString(),
            },
        },
    },
};
