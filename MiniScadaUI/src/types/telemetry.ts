/**
 * Интерфейсы рантайм-данных, телеметрии и потокового состояния SCADA.
 * Соответствует ТЗ №1 (IDeviceState, IChannelState, потоковые DTO) и фактическому формату useTelemetryStore.
 */

import type { DigitalChannelType, AnalogChannelType } from './config';

export type TelemetryQuality = 'GOOD' | 'BAD' | 'COMM_FAILURE';

export const TELEMETRY_QUALITY_GOOD = 'GOOD';
export const TELEMETRY_QUALITY_BAD = 'BAD';
export const TELEMETRY_QUALITY_COMM_FAILURE = 'COMM_FAILURE';

export type DeviceConnectionStatus =
    'connected' | 'disconnected' | 'connecting' | 'error' | 'ONLINE' | 'OFFLINE' | 'COMM_ERROR';

/** Состояние цифрового канала (DI/DO) в рантайме */
export interface IDigitalChannelState {
    readonly channel_id: string;
    readonly type: DigitalChannelType;
    readonly value: boolean | null;
    readonly raw_value?: number | boolean | null;
    readonly quality: TelemetryQuality;
    readonly timestamp?: string; // ISO 8601
}

/** Состояние аналогового канала (AI) в рантайме */
export interface IAnalogChannelState {
    readonly channel_id: string;
    readonly type: AnalogChannelType;
    readonly raw_value?: number | null;
    readonly value: number | null;
    readonly unit?: string;
    readonly quality: TelemetryQuality;
    readonly timestamp?: string; // ISO 8601
    readonly k?: number;
    readonly b?: number;
}

export type IChannelState = IDigitalChannelState | IAnalogChannelState;

/**
 * Пакет телеметрии отдельного канала (нормализованная запись в useTelemetryStore)
 */
export interface IChannelTelemetry {
    readonly channel_id: string;
    readonly name?: string;
    readonly type?: DigitalChannelType | AnalogChannelType;
    readonly timestamp?: string; // ISO 8601
    readonly value?: number | boolean | null;
    readonly raw_value?: number | boolean | null;
    readonly unit?: string;
    readonly k?: number;
    readonly b?: number;
    readonly quality?: TelemetryQuality;
}

export type ChannelTelemetry = IChannelTelemetry;

/** Снимок данных отдельного устройства внутри пакета опроса */
export interface ITelemetryDeviceSnapshot {
    readonly device_id?: string;
    readonly name?: string;
    readonly status?: DeviceConnectionStatus | string;
    readonly is_online?: boolean;
    readonly endpoint?: string;
    readonly timestamp?: string;
    readonly channels?: Readonly<Record<string, IChannelTelemetry>>;
}

/** Композитный снимок от ModbusPoller */
export interface ITelemetrySnapshot {
    readonly timestamp?: string;
    readonly poll_interval_s?: number;
    readonly devices: Readonly<Record<string, ITelemetryDeviceSnapshot>>;
}

/**
 * Рантайм-метаданные и статус устройства в хранилище useTelemetryStore
 */
export interface IDeviceRuntimeInfo {
    readonly device_id: string;
    readonly name?: string;
    readonly status: DeviceConnectionStatus;
    readonly is_online: boolean;
    readonly endpoint?: string;
    readonly last_poll_timestamp?: string | null;
    readonly error_message?: string | null;
}

/**
 * Агрегированное рантайм-состояние устройства, передаваемое бэкендом в UI
 */
export interface IDeviceState extends IDeviceRuntimeInfo {
    /** Карта текущих состояний каналов (ключ - channel_id) */
    readonly channels: Readonly<Record<string, IChannelState | IChannelTelemetry>>;
}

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

/** Команда оператора на запись значения в канал (DO) */
export interface IWriteChannelCommand {
    readonly channel_id: string;
    readonly value: boolean | number;
}
