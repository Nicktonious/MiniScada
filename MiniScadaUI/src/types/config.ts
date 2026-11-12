/**
 * Интерфейсы статической конфигурации Modbus-устройств.
 * Соответствует ТЗ №1 и схеме config.schema.json.
 */

export type ConnectionType = 'tcp' | 'rtu';

export type RegisterTable =
    | 'discrete_inputs' // 1x (FC 02)
    | 'coils' // 0x (FC 01, 05, 15)
    | 'input_registers' // 3x (FC 04)
    | 'holding_registers'; // 4x (FC 03, 06, 16)

export type DigitalRegisterTable = 'discrete_inputs' | 'coils';
export type AnalogRegisterTable = 'input_registers' | 'holding_registers';

export type DataType = 'bool' | 'uint16' | 'int16' | 'uint32' | 'int32' | 'float32';

export type Endianness = 'big' | 'little';

export type DigitalChannelType = 'DI' | 'DO';
export type AnalogChannelType = 'AI';
export type ChannelType = DigitalChannelType | AnalogChannelType;

export const CHANNEL_TYPE_LABELS: Readonly<Record<ChannelType, string>> = {
    DI: 'DI (Дискретный вход)',
    DO: 'DO (Дискретный выход)',
    AI: 'AI (Аналоговый вход)',
};

export const CHANNEL_TYPE_SHORT_LABELS: Readonly<Record<ChannelType, string>> = {
    DI: 'DI (Вход)',
    DO: 'DO (Выход)',
    AI: 'AI (Аналог.)',
};

export const MODBUS_ADDRESS_MIN = 0;
export const MODBUS_ADDRESS_MAX = 65535;

export const REGISTER_TABLES_BY_CHANNEL_TYPE: Readonly<Record<ChannelType, readonly RegisterTable[]>> = {
    AI: ['input_registers', 'holding_registers'],
    DI: ['discrete_inputs', 'coils'],
    DO: ['coils', 'discrete_inputs'],
};

export type SimulationPattern =
    'constant' | 'sine' | 'random_walk' | 'linear_ramp' | 'toggle' | 'pulse';

export interface ModbusTcpSettings {
    readonly host: string;
    readonly port: number;
    readonly timeout_ms?: number;
}

export interface ModbusRtuSettings {
    readonly port: string;
    readonly baudrate: number;
    readonly data_bits?: 7 | 8;
    readonly parity?: 'N' | 'E' | 'O';
    readonly stop_bits?: 1 | 2;
    readonly timeout_ms?: number;
}

export interface ConnectionConfig {
    readonly type: ConnectionType;
    readonly tcp?: Readonly<ModbusTcpSettings>;
    readonly rtu?: Readonly<ModbusRtuSettings>;
}

export interface PollingConfig {
    readonly enabled?: boolean;
    readonly poll_interval_ms: number;
    readonly coefficients_poll_interval_ms?: number;
    readonly max_retries?: number;
}

export interface ModbusMapping {
    readonly table: RegisterTable;
    readonly address: number;
    readonly data_type?: DataType;
    readonly byte_order?: Endianness;
    readonly word_order?: Endianness;
}

export interface DigitalModbusMapping extends ModbusMapping {
    readonly table: DigitalRegisterTable;
    readonly data_type?: 'bool';
}

export interface AnalogModbusMapping extends ModbusMapping {
    readonly table: AnalogRegisterTable;
    readonly data_type?: Exclude<DataType, 'bool'>;
}

export interface PhysicalRange {
    readonly min_val: number;
    readonly max_val: number;
    readonly unit: string;
    readonly raw_min?: number;
    readonly raw_max?: number;
}

export interface CoefficientRegister {
    readonly table?: 'holding_registers';
    readonly address: number;
    readonly data_type?: DataType;
    readonly byte_order?: Endianness;
    readonly word_order?: Endianness;
    readonly default_value: number;
    readonly description?: string;
}

export interface AICoefficients {
    readonly k: Readonly<CoefficientRegister>;
    readonly b: Readonly<CoefficientRegister>;
}

export interface SimulationConfig {
    readonly pattern: SimulationPattern;
    readonly period_seconds?: number;
    readonly noise_amplitude?: number;
    readonly initial_value?: number | boolean;
    readonly toggle_interval_seconds?: number;
}

export interface IBaseChannel {
    readonly channel_id: string;
    readonly name: string;
    readonly alias?: string | null;
    readonly description?: string;
    readonly type: ChannelType;
    readonly table?: RegisterTable;
    readonly address?: number;
    readonly unit?: string | null;
    readonly hidden?: boolean;
    readonly modbus?: Readonly<ModbusMapping>;
    readonly simulation?: Readonly<SimulationConfig>;
}

export interface IDigitalChannel extends IBaseChannel {
    readonly type: DigitalChannelType;
    readonly modbus?: Readonly<DigitalModbusMapping>;
    readonly physical_range?: never;
    readonly coefficients?: never;
}

export interface IAnalogChannel extends IBaseChannel {
    readonly type: AnalogChannelType;
    readonly modbus?: Readonly<AnalogModbusMapping>;
    readonly physical_range?: Readonly<PhysicalRange>;
    readonly coefficients?: Readonly<AICoefficients>;
}

export type IChannel = IDigitalChannel | IAnalogChannel;

export interface IDeviceConfig {
    readonly schema_version?: string;
    readonly device_id: string;
    readonly name: string;
    readonly description?: string;
    readonly slave_id: number;
    readonly enabled?: boolean;
    readonly connection?: Readonly<ConnectionConfig>;
    readonly tcp?: Readonly<ModbusTcpSettings>;
    readonly rtu?: Readonly<ModbusRtuSettings>;
    readonly polling?: Readonly<PollingConfig>;
    readonly channels: readonly IChannel[];
}
