import type { IDeviceConfig, IChannel, ChannelType, RegisterTable } from '../types/index.ts';
import { isAnalogChannel } from '../types/index.ts';

export * from './channelEditAdapter.ts';

/**
 * Канонический тип конфигурации устройства (ре-экспорт IDeviceConfig).
 */
export type IDeviceConfigCompat = IDeviceConfig;
export type IChannelConfigCompat = IChannel;

/**
 * Нормализованные параметры подключения устройства для отображения в UI.
 */
export interface IDeviceConnectionInfo {
    readonly protocol: string;
    readonly endpoint: string;
    readonly slaveId: number;
    readonly polling: string;
}

/**
 * Нормализованные метаданные регистра и единицы измерения канала.
 */
export interface IChannelModbusMeta {
    readonly table: RegisterTable;
    readonly address: number;
    readonly unit: string;
}

/**
 * Возвращает каноническую таблицу регистров Modbus по умолчанию для заданного типа канала.
 */
export function getDefaultTableForChannelType(type: ChannelType): RegisterTable {
    if (type === 'DI') return 'discrete_inputs';
    if (type === 'DO') return 'coils';
    return 'input_registers';
}

/**
 * Извлекает нормализованную таблицу, адрес регистра и единицу измерения канала,
 * учитывая как вложенный блок `modbus` / `physical_range`, так и плоские поля DTO.
 */
export function getChannelModbusMeta(ch: IChannel): IChannelModbusMeta {
    const address =
        typeof ch.modbus?.address === 'number'
            ? ch.modbus.address
            : typeof ch.address === 'number'
              ? ch.address
              : 0;

    const table: RegisterTable =
        ch.modbus?.table || ch.table || getDefaultTableForChannelType(ch.type);

    const analog = isAnalogChannel(ch);
    const unit =
        ch.unit !== undefined && ch.unit !== null
            ? ch.unit
            : analog && ch.physical_range?.unit
              ? ch.physical_range.unit
              : '';

    return { table, address, unit };
}

/**
 * Проверяет, включена ли конфигурация устройства для опроса.
 */
export function isDeviceConfigEnabled(device?: IDeviceConfigCompat | null): boolean {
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
    enabled: boolean,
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
 * Извлекает и валидирует список конфигураций устройств из произвольного JSON
 * (одиночный объект устройства, массив устройств или `{ devices: [...] }`).
 */
export function parseUploadedDeviceConfigs(rawData: unknown): IDeviceConfigCompat[] {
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
                : typeof (obj.polling as Record<string, unknown> | undefined)?.enabled === 'boolean'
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
            'Файл не содержит валидных конфигураций устройств (отсутствует обязательное поле device_id)',
        );
    }

    return parsed;
}

/**
 * Извлекает и нормализует параметры подключения Modbus-устройства
 * из статической конфигурации (вложенной или плоской DTO).
 */
export function extractConnectionInfo(device: IDeviceConfigCompat): IDeviceConnectionInfo {
    const connectionInfo = {
        protocol: 'Modbus TCP',
        endpoint: '—',
        slaveId: device.slave_id ?? 1,
        polling: device.polling?.poll_interval_ms
            ? `${device.polling.poll_interval_ms} мс`
            : '5000 мс',
    };

    const tcp =
        device.tcp ?? (device.connection?.type === 'tcp' ? device.connection.tcp : undefined);
    const rtu =
        device.rtu ?? (device.connection?.type === 'rtu' ? device.connection.rtu : undefined);

    if (tcp) {
        connectionInfo.protocol = 'Modbus TCP';
        connectionInfo.endpoint = `${tcp.host}:${tcp.port}`;
    } else if (rtu) {
        connectionInfo.protocol = 'Modbus RTU';
        connectionInfo.endpoint = `${rtu.port} (${rtu.baudrate} бод)`;
    }

    return connectionInfo;
}
