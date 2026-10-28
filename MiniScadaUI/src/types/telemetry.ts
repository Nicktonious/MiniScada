/**
 * Интерфейсы рантайм-данных, телеметрии и потокового состояния SCADA.
 * Соответствует ТЗ №1 (IDeviceState, IChannelState, потоковые DTO).
 */

import type { DigitalChannelType, AnalogChannelType } from './config';

export type TelemetryQuality = 'GOOD' | 'BAD' | 'COMM_FAILURE';

export type DeviceConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

/** Состояние цифрового канала (DI/DO) в рантайме */
export interface IDigitalChannelState {
  readonly channel_id: string;
  readonly type: DigitalChannelType;
  readonly value: boolean;
  readonly quality: TelemetryQuality;
  readonly timestamp: string; // ISO 8601
}

/** Состояние аналогового канала (AI) в рантайме */
export interface IAnalogChannelState {
  readonly channel_id: string;
  readonly type: AnalogChannelType;
  readonly raw_value: number;
  readonly engineering_value: number;
  readonly unit: string;
  readonly quality: TelemetryQuality;
  readonly timestamp: string; // ISO 8601
  readonly k?: number;
  readonly b?: number;
}

export type IChannelState = IDigitalChannelState | IAnalogChannelState;

/**
 * Пакет телеметрии отдельного канала
 */
export interface IChannelTelemetry {
  readonly channel_id: string;
  readonly timestamp: string; // ISO 8601
  readonly raw_value: number | boolean;
  readonly engineering_value: number | boolean;
  readonly unit?: string;
  readonly quality: TelemetryQuality;
}

export type ChannelTelemetry = IChannelTelemetry;

/**
 * Агрегированное рантайм-состояние устройства, передаваемое бэкендом в UI
 */
export interface IDeviceState {
  readonly device_id: string;
  readonly status: DeviceConnectionStatus;
  readonly is_online: boolean;
  readonly last_poll_timestamp: string; // ISO 8601
  readonly error_message?: string | null;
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
