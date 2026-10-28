/**
 * TypeScript интерфейсы, DTO и утилиты для SCADA-системы (Modbus-конфигурация и рантайм-данные).
 * Служит Single Source of Truth для React UI, backend-опросника и эмулятора.
 * Соответствует ТЗ №1 (IDeviceConfig, IChannel, IDigitalChannel, IAnalogChannel, IDeviceState).
 */

// ============================================================================
// 1. БАЗОВЫЕ ТИПЫ И ПЕРЕЧИСЛЕНИЯ (ENUMS / UNION TYPES)
// ============================================================================

export type ConnectionType = 'tcp' | 'rtu';

export type RegisterTable =
  | 'discrete_inputs'   // 1x (FC 02)
  | 'coils'             // 0x (FC 01, 05, 15)
  | 'input_registers'   // 3x (FC 04)
  | 'holding_registers'; // 4x (FC 03, 06, 16)

export type DigitalRegisterTable = 'discrete_inputs' | 'coils';
export type AnalogRegisterTable = 'input_registers' | 'holding_registers';

export type DataType =
  | 'bool'
  | 'uint16'
  | 'int16'
  | 'uint32'
  | 'int32'
  | 'float32';

export type Endianness = 'big' | 'little';

export type DigitalChannelType = 'DI' | 'DO';
export type AnalogChannelType = 'AI';
export type ChannelType = DigitalChannelType | AnalogChannelType;

export type SimulationPattern =
  | 'constant'
  | 'sine'
  | 'random_walk'
  | 'linear_ramp'
  | 'toggle'
  | 'pulse';

export type TelemetryQuality = 'GOOD' | 'BAD' | 'COMM_FAILURE';

export type DeviceConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

// ============================================================================
// 2. СТАТИЧЕСКАЯ КОНФИГУРАЦИЯ УСТРОЙСТВА (СТРОГИЕ READONLY ИНТЕРФЕЙСЫ)
// ============================================================================

export interface ModbusTcpSettings {
  /** IP-адрес или доменное имя Modbus TCP сервера */
  readonly host: string;
  /** Порт (по умолчанию 502) */
  readonly port: number;
  /** Таймаут ответа в мс */
  readonly timeout_ms?: number;
}

export interface ModbusRtuSettings {
  /** Имя последовательного порта (/dev/ttyUSB0, COM3 и т.п.) */
  readonly port: string;
  /** Скорость передачи (бод) */
  readonly baudrate: number;
  /** Количество бит данных (7 или 8) */
  readonly data_bits?: 7 | 8;
  /** Контроль четности: 'N' (None), 'E' (Even), 'O' (Odd) */
  readonly parity?: 'N' | 'E' | 'O';
  /** Количество стоповых бит (1 или 2) */
  readonly stop_bits?: 1 | 2;
  /** Таймаут ответа в мс */
  readonly timeout_ms?: number;
}

export interface ConnectionConfig {
  /** Тип протокола: tcp или rtu */
  readonly type: ConnectionType;
  /** Настройки для TCP подключения */
  readonly tcp?: Readonly<ModbusTcpSettings>;
  /** Настройки для последовательного RTU подключения */
  readonly rtu?: Readonly<ModbusRtuSettings>;
}

export interface PollingConfig {
  /** Включен ли автоматический опрос устройства */
  readonly enabled?: boolean;
  /** Периодичность опроса текущих значений каналов (мс) */
  readonly poll_interval_ms: number;
  /** Периодичность чтения калибровочных коэффициентов k и b из Holding Registers (мс) */
  readonly coefficients_poll_interval_ms?: number;
  /** Максимальное число повторных попыток при ошибке связи */
  readonly max_retries?: number;
}

export interface ModbusMapping {
  /** Таблица регистров Modbus */
  readonly table: RegisterTable;
  /** 0-based адрес смещения регистра */
  readonly address: number;
  /** Тип данных */
  readonly data_type?: DataType;
  /** Порядок байтов */
  readonly byte_order?: Endianness;
  /** Порядок слов (для 32-битных типов) */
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
  /** Минимальное инженерное значение физической величины */
  readonly min_val: number;
  /** Максимальное инженерное значение физической величины */
  readonly max_val: number;
  /** Единица измерения (bar, °C, mA, V, % и т.д.) */
  readonly unit: string;
  /** Минимальный сырой код АЦП/регистра (по умолчанию 0) */
  readonly raw_min?: number;
  /** Максимальный сырой код АЦП/регистра (по умолчанию 65535) */
  readonly raw_max?: number;
}

export interface CoefficientRegister {
  /** Таблица регистров (всегда holding_registers) */
  readonly table?: 'holding_registers';
  /** 0-based начальный адрес Holding Register */
  readonly address: number;
  /** Тип данных (по умолчанию float32) */
  readonly data_type?: DataType;
  /** Порядок байтов */
  readonly byte_order?: Endianness;
  /** Порядок слов */
  readonly word_order?: Endianness;
  /** Начальное значение коэффициента */
  readonly default_value: number;
  /** Описание коэффициента */
  readonly description?: string;
}

export interface AICoefficients {
  /** Коэффициент наклона / масштабирования (Slope / Gain) */
  readonly k: Readonly<CoefficientRegister>;
  /** Аддитивное смещение нуля (Zero Offset / Bias) */
  readonly b: Readonly<CoefficientRegister>;
}

export interface SimulationConfig {
  /** Алгоритм симуляции сигнала */
  readonly pattern: SimulationPattern;
  /** Период цикла в секундах */
  readonly period_seconds?: number;
  /** Амплитуда шума */
  readonly noise_amplitude?: number;
  /** Начальное значение */
  readonly initial_value?: number | boolean;
  /** Период переключения для DI в секундах */
  readonly toggle_interval_seconds?: number;
}

// ============================================================================
// 3. ТИПИЗАЦИЯ КАНАЛОВ (IChannel, IDigitalChannel, IAnalogChannel)
// ============================================================================

export interface IBaseChannel {
  /** Уникальный строковый идентификатор канала (slug) */
  readonly channel_id: string;
  /** Человекочитаемое имя канала */
  readonly name: string;
  /** Подробное описание назначения канала */
  readonly description?: string;
  /** Тип канала: DI, DO или AI */
  readonly type: ChannelType;
  /** Параметры Modbus-адресации */
  readonly modbus: Readonly<ModbusMapping>;
  /** Параметры симуляции для эмулятора */
  readonly simulation?: Readonly<SimulationConfig>;
}

/**
 * Дискретный канал ввода-вывода (DI / DO).
 * Значения: true/false (0/1). Физический диапазон и коэффициенты калибровки отсутствуют.
 */
export interface IDigitalChannel extends IBaseChannel {
  readonly type: DigitalChannelType;
  readonly modbus: Readonly<DigitalModbusMapping>;
  readonly physical_range?: never;
  readonly coefficients?: never;
}

/**
 * Аналоговый канал ввода (AI).
 * Обязательно содержит физический диапазон (PhysicalRange) и коэффициенты калибровки k, b (AICoefficients).
 */
export interface IAnalogChannel extends IBaseChannel {
  readonly type: AnalogChannelType;
  readonly modbus: Readonly<AnalogModbusMapping>;
  readonly physical_range: Readonly<PhysicalRange>;
  readonly coefficients: Readonly<AICoefficients>;
}

/**
 * Дискриминированное объединение (Discriminated Union) каналов Modbus.
 * Гарантирует авто-сужение типа по полю `type`.
 */
export type IChannel = IDigitalChannel | IAnalogChannel;

/** Псевдоним для совместимости со старым кодом */
export type ChannelConfig = IChannel;

/**
 * Конфигурация Modbus-устройства (Single Source of Truth).
 */
export interface IDeviceConfig {
  /** Версия схемы (например, "1.0") */
  readonly schema_version: '1.0';
  /** Уникальный идентификатор устройства */
  readonly device_id: string;
  /** Имя устройства/модуля */
  readonly name: string;
  /** Описание устройства */
  readonly description?: string;
  /** Modbus Slave / Unit ID (1..247) */
  readonly slave_id: number;
  /** Настройки подключения */
  readonly connection: Readonly<ConnectionConfig>;
  /** Настройки опроса */
  readonly polling?: Readonly<PollingConfig>;
  /** Список каналов */
  readonly channels: readonly IChannel[];
}

/** Псевдоним для совместимости со старым кодом */
export type ModbusDeviceConfig = IDeviceConfig;

// ============================================================================
// 4. ТИПИЗАЦИЯ РАНТАЙМ-ДАННЫХ И ТЕЛЕМЕТРИИ (IDeviceState, IChannelState)
// ============================================================================

/** Состояние дискретного канала в рантайме */
export interface IDigitalChannelState {
  readonly channel_id: string;
  readonly type: DigitalChannelType;
  readonly value: boolean;
  readonly quality: TelemetryQuality;
  readonly timestamp: string; // ISO 8601
}

/** Состояние аналогового канала в рантайме */
export interface IAnalogChannelState {
  readonly channel_id: string;
  readonly type: AnalogChannelType;
  /** Сырой код регистра (отсчеты АЦП) */
  readonly raw_value: number;
  /** Инженерное значение y = k * x + b */
  readonly engineering_value: number;
  /** Единица измерения */
  readonly unit: string;
  readonly quality: TelemetryQuality;
  readonly timestamp: string; // ISO 8601
  /** Актуальный коэффициент наклона */
  readonly k?: number;
  /** Актуальный сдвиг нуля */
  readonly b?: number;
}

/** Дискриминированное объединение состояний каналов */
export type IChannelState = IDigitalChannelState | IAnalogChannelState;

/**
 * Структура пакета телеметрии отдельного канала
 */
export interface IChannelTelemetry {
  readonly channel_id: string;
  readonly timestamp: string; // ISO 8601
  readonly raw_value: number | boolean;
  readonly engineering_value: number | boolean;
  readonly unit?: string;
  readonly quality: TelemetryQuality;
}

/** Псевдоним для совместимости */
export type ChannelTelemetry = IChannelTelemetry;

/**
 * Агрегированное рантайм-состояние устройства, передаваемое бэкендом в UI
 */
export interface IDeviceState {
  /** Идентификатор устройства */
  readonly device_id: string;
  /** Статус подключения к шине Modbus */
  readonly status: DeviceConnectionStatus;
  /** Флаг доступности устройства online */
  readonly is_online: boolean;
  /** Временная метка последнего успешного опроса */
  readonly last_poll_timestamp: string; // ISO 8601
  /** Сообщение об ошибке (при наличии аварии) */
  readonly error_message?: string | null;
  /** Карта текущих состояний каналов (ключ - channel_id) */
  readonly channels: Readonly<Record<string, IChannelState | IChannelTelemetry>>;
}

// ============================================================================
// 5. ПОТОКОВЫЕ DTO (WEBSOCKET / REST) И КОМАНДЫ
// ============================================================================

/** Пакет потокового обновления телеметрии */
export interface ITelemetryUpdateDTO {
  readonly event: 'telemetry';
  readonly device_id: string;
  readonly timestamp: string;
  readonly data: readonly IChannelTelemetry[];
}

/** Событие изменения статуса связи с устройством */
export interface IDeviceStatusDTO {
  readonly event: 'device_status';
  readonly device_id: string;
  readonly is_online: boolean;
  readonly status: DeviceConnectionStatus;
  readonly timestamp: string;
  readonly error?: string | null;
}

export type ITelemetryMessage = ITelemetryUpdateDTO | IDeviceStatusDTO;

/** Команда оператора на запись значения в канал (например, переключение DO) */
export interface IWriteChannelCommand {
  readonly channel_id: string;
  readonly value: boolean | number;
}

// ============================================================================
// 6. DTO ПРОФИЛЕЙ МОНИТОРИНГА И ГРУПП (ДЛЯ ТЗ №3)
// ============================================================================

export interface IMonitoringChannelRef {
  /** ID устройства, к которому принадлежит канал */
  readonly device_id: string;
  /** ID канала на устройстве */
  readonly channel_id: string;
  /** Пользовательский псевдоним (alias) */
  readonly alias: string;
  /** Единица измерения */
  readonly unit?: string;
}

export interface IMonitoringGroup {
  /** Уникальный ID группы */
  readonly id: string;
  /** Человекочитаемое название группы */
  readonly name: string;
  /** Каналы, включенные в группу */
  readonly channels: readonly IMonitoringChannelRef[];
}

export interface IMonitoringProfile {
  /** Уникальный идентификатор профиля */
  readonly id: string;
  /** Название профиля (например, "Основная котельная") */
  readonly name: string;
  /** Список групп каналов в профиле */
  readonly groups: readonly IMonitoringGroup[];
  /** Дата создания */
  readonly created_at?: string;
  /** Дата последнего изменения */
  readonly updated_at?: string;
}

// ============================================================================
// 7. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ И TYPE GUARDS
// ============================================================================

/** Type guard для проверки, является ли канал аналоговым */
export function isAnalogChannel(channel: IChannel): channel is IAnalogChannel {
  return channel.type === 'AI';
}

/** Type guard для проверки, является ли канал дискретным */
export function isDigitalChannel(channel: IChannel): channel is IDigitalChannel {
  return channel.type === 'DI' || channel.type === 'DO';
}

/**
 * Преобразование сырого значения x в физическую инженерную величину y:
 * y = k * x + b
 */
export function calculateEngineeringValue(raw: number, k: number, b: number): number {
  return k * raw + b;
}

/**
 * Преобразование инженерной величины y обратно в сырой код регистра x:
 * x = (y - b) / k
 */
export function calculateRawValue(eng: number, k: number, b: number): number {
  if (Math.abs(k) < 1e-9) {
    return 0;
  }
  return Math.round((eng - b) / k);
}
