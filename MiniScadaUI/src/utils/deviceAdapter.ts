import type {
  IDeviceConfig,
  IChannel,
  ChannelType,
  ModbusTcpSettings,
  ModbusRtuSettings,
  ConnectionConfig,
} from '../types';
import { isAnalogChannel } from '../types';

/**
 * Расширенный тип конфигурации устройства, учитывающий как вложенную схему
 * `Common/config.schema.json` (`device.connection`), так и плоский DTO от API (`/api/devices`).
 */
export interface IDeviceConfigCompat extends Omit<IDeviceConfig, 'connection'> {
  readonly enabled?: boolean;
  readonly connection?: Readonly<ConnectionConfig>;
  readonly tcp?: Readonly<ModbusTcpSettings>;
  readonly rtu?: Readonly<ModbusRtuSettings>;
}

/**
 * Нормализованные параметры подключения устройства для отображения в UI.
 */
export interface IDeviceConnectionInfo {
  readonly protocol: string;
  readonly endpoint: string;
  readonly timeout: string;
  readonly slaveId: number;
  readonly polling: string;
}

/**
 * Черновик редактирования параметров канала в карточке устройства.
 */
export interface IChannelEditDraft {
  readonly channel_id: string;
  readonly name: string;
  readonly type: ChannelType;
  readonly alias: string;
  readonly address: number;
  readonly unit: string;
  readonly hidden: boolean;
}

/**
 * Проверяет, включена ли конфигурация устройства для опроса.
 */
export function isDeviceConfigEnabled(
  device?: IDeviceConfigCompat | null
): boolean {
  if (!device) return false;
  if (typeof device.enabled === 'boolean') {
    return device.enabled;
  }
  if (typeof device.polling?.enabled === 'boolean') {
    return device.polling.enabled;
  }
  return true;
}

/**
 * Возвращает копию конфигурации устройства с обновленным флагом активности `enabled`.
 */
export function withDeviceConfigEnabled(
  device: IDeviceConfigCompat,
  enabled: boolean
): IDeviceConfigCompat {
  return {
    ...device,
    enabled,
    polling: device.polling
      ? { ...device.polling, enabled }
      : { poll_interval_ms: 5000, enabled },
  };
}

/**
 * Извлекает список черновиков редактирования каналов из конфигурации устройства.
 */
export function extractChannelEditDrafts(
  device: IDeviceConfigCompat
): IChannelEditDraft[] {
  const channels = Array.isArray(device.channels) ? device.channels : [];
  return channels.map((ch) => {
    const address =
      typeof ch.modbus?.address === 'number'
        ? ch.modbus.address
        : typeof ch.address === 'number'
        ? ch.address
        : 0;

    const unit =
      ch.unit !== undefined && ch.unit !== null
        ? ch.unit
        : isAnalogChannel(ch) && ch.physical_range?.unit
        ? ch.physical_range.unit
        : '';

    return {
      channel_id: ch.channel_id,
      name: ch.name || ch.channel_id,
      type: ch.type,
      alias: ch.alias || '',
      address,
      unit,
      hidden: Boolean(ch.hidden),
    };
  });
}

/**
 * Применяет отредактированные параметры каналов к конфигурации устройства
 * (обновляя как плоские поля DTO, так и вложенные `modbus.address` и `physical_range.unit`).
 */
export function applyChannelEditsToDevice(
  device: IDeviceConfigCompat,
  drafts: readonly IChannelEditDraft[]
): IDeviceConfigCompat {
  const draftById = new Map(drafts.map((d) => [d.channel_id, d]));
  const channels = Array.isArray(device.channels) ? device.channels : [];

  const updatedChannels: IChannel[] = channels.map((ch) => {
    const draft = draftById.get(ch.channel_id);
    if (!draft) return ch;

    const trimmedAlias = draft.alias.trim();
    const trimmedUnit = draft.unit.trim();
    const safeAddress = Math.max(
      0,
      Math.min(65535, Number.isFinite(draft.address) ? Math.trunc(draft.address) : 0)
    );

    const updatedModbus = ch.modbus
      ? { ...ch.modbus, address: safeAddress }
      : undefined;

    if (isAnalogChannel(ch)) {
      return {
        ...ch,
        alias: trimmedAlias || null,
        address: safeAddress,
        unit: trimmedUnit,
        hidden: Boolean(draft.hidden),
        ...(updatedModbus ? { modbus: updatedModbus } : {}),
        ...(ch.physical_range
          ? {
              physical_range: {
                ...ch.physical_range,
                unit: trimmedUnit,
              },
            }
          : {}),
      };
    }

    return {
      ...ch,
      alias: trimmedAlias || null,
      address: safeAddress,
      unit: trimmedUnit || null,
      hidden: Boolean(draft.hidden),
      ...(updatedModbus ? { modbus: updatedModbus } : {}),
    };
  });

  return {
    ...device,
    channels: updatedChannels,
  };
}

/**
 * Извлекает и валидирует список конфигураций устройств из произвольного JSON
 * (одиночный объект устройства, массив устройств или `{ devices: [...] }`).
 */
export function parseUploadedDeviceConfigs(
  rawData: unknown
): IDeviceConfigCompat[] {
  let candidates: unknown[] = [];

  if (Array.isArray(rawData)) {
    candidates = rawData;
  } else if (rawData && typeof rawData === 'object') {
    const record = rawData as Record<string, unknown>;
    if (Array.isArray(record.devices)) {
      candidates = record.devices;
    } else {
      candidates = [record];
    }
  }

  const parsed: IDeviceConfigCompat[] = [];

  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.device_id !== 'string' || !obj.device_id.trim()) {
      continue;
    }

    const enabled =
      typeof obj.enabled === 'boolean'
        ? obj.enabled
        : typeof (obj.polling as Record<string, unknown> | undefined)?.enabled ===
          'boolean'
        ? Boolean((obj.polling as Record<string, unknown>).enabled)
        : true;

    parsed.push({
      ...(obj as unknown as IDeviceConfigCompat),
      device_id: obj.device_id.trim(),
      name:
        typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim()
          : obj.device_id.trim(),
      slave_id: typeof obj.slave_id === 'number' ? obj.slave_id : 1,
      enabled,
      channels: Array.isArray(obj.channels) ? obj.channels : [],
    });
  }

  if (parsed.length === 0) {
    throw new Error(
      'Файл не содержит валидных конфигураций устройств (отсутствует обязательное поле device_id)'
    );
  }

  return parsed;
}

/**
 * Извлекает и нормализует параметры подключения Modbus-устройства
 * из статической конфигурации (вложенной или плоской DTO) и рантайм-метаданных.
 */
export function extractConnectionInfo(
  device: IDeviceConfigCompat,
  runtimeEndpoint?: string
): IDeviceConnectionInfo {
  const connectionInfo: {
    protocol: string;
    endpoint: string;
    timeout: string;
    slaveId: number;
    polling: string;
  } = {
    protocol: 'Modbus TCP',
    endpoint: runtimeEndpoint || '—',
    timeout: '—',
    slaveId: device.slave_id ?? 1,
    polling: device.polling?.poll_interval_ms
      ? `${device.polling.poll_interval_ms} мс`
      : '5000 мс',
  };

  try {
    // 1. Плоский формат DTO от API бэкенда (/api/devices)
    if (device.tcp) {
      connectionInfo.protocol = 'Modbus TCP';
      connectionInfo.endpoint = `${device.tcp.host}:${device.tcp.port}`;
      connectionInfo.timeout = device.tcp.timeout_ms ? `${device.tcp.timeout_ms} мс` : '—';
    } else if (device.rtu) {
      connectionInfo.protocol = 'Modbus RTU';
      connectionInfo.endpoint = `${device.rtu.port} (${device.rtu.baudrate} бод)`;
      connectionInfo.timeout = device.rtu.timeout_ms ? `${device.rtu.timeout_ms} мс` : '—';
    }
    // 2. Вложенный формат схемы Common/config.schema.json (device.connection.tcp / rtu)
    else if (device.connection) {
      if (device.connection.type === 'tcp' && device.connection.tcp) {
        connectionInfo.protocol = 'Modbus TCP';
        connectionInfo.endpoint = `${device.connection.tcp.host}:${device.connection.tcp.port}`;
        connectionInfo.timeout = device.connection.tcp.timeout_ms
          ? `${device.connection.tcp.timeout_ms} мс`
          : '—';
      } else if (device.connection.type === 'rtu' && device.connection.rtu) {
        connectionInfo.protocol = 'Modbus RTU';
        connectionInfo.endpoint = `${device.connection.rtu.port} (${device.connection.rtu.baudrate} бод)`;
        connectionInfo.timeout = device.connection.rtu.timeout_ms
          ? `${device.connection.rtu.timeout_ms} мс`
          : '—';
      }
    }
  } catch (err) {
    console.error(
      `Ошибка парсинга параметров подключения для устройства ${device.device_id}:`,
      err
    );
  }

  return connectionInfo;
}
