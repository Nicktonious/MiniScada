import type {
    IDeviceConfig,
    IChannel,
    IDigitalChannel,
    IAnalogChannel,
    ChannelType,
    RegisterTable,
    DigitalRegisterTable,
    AnalogRegisterTable,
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
 * Полный черновик редактирования канала в карточке устройства (поддерживает создание,
 * смену типа DI/DO/AI, настройку таблицы и адреса регистра, диапазона и коэффициентов).
 */
export interface IChannelEditDraft {
    /** Внутренний стабильный ключ строки редактора (не меняется при вводе нового channel_id) */
    readonly uid: string;
    readonly isNew?: boolean;
    readonly channel_id: string;
    readonly name: string;
    readonly type: ChannelType;
    readonly table: RegisterTable;
    readonly alias: string;
    readonly address: number;
    readonly unit: string;
    readonly hidden: boolean;
    readonly min_val: number;
    readonly max_val: number;
    readonly k_address: number;
    readonly k_default: number;
    readonly b_address: number;
    readonly b_default: number;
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
 * Извлекает список черновиков редактирования каналов из конфигурации устройства.
 */
export function extractChannelEditDrafts(device: IDeviceConfigCompat): IChannelEditDraft[] {
    const channels = Array.isArray(device.channels) ? device.channels : [];
    return channels.map((ch, idx) => {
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

        const minVal = analog && ch.physical_range ? ch.physical_range.min_val : 0;
        const maxVal = analog && ch.physical_range ? ch.physical_range.max_val : 100;

        const kAddress = analog && ch.coefficients?.k ? ch.coefficients.k.address : 100;
        const kDefault = analog && ch.coefficients?.k ? ch.coefficients.k.default_value : 1.0;
        const bAddress = analog && ch.coefficients?.b ? ch.coefficients.b.address : 102;
        const bDefault = analog && ch.coefficients?.b ? ch.coefficients.b.default_value : 0.0;

        return {
            uid: `existing_${ch.channel_id}_${idx}`,
            isNew: false,
            channel_id: ch.channel_id,
            name: ch.name || ch.channel_id,
            type: ch.type,
            table,
            alias: ch.alias || '',
            address,
            unit,
            hidden: Boolean(ch.hidden),
            min_val: minVal,
            max_val: maxVal,
            k_address: kAddress,
            k_default: kDefault,
            b_address: bAddress,
            b_default: bDefault,
        };
    });
}

/**
 * Создает новый черновик канала с уникальным `channel_id` и начальными параметрами по типу.
 */
export function createEmptyChannelDraft(
    existingDrafts: readonly IChannelEditDraft[],
    type: ChannelType = 'AI',
): IChannelEditDraft {
    const existingIds = new Set(existingDrafts.map((d) => d.channel_id.trim()));
    const prefix = type.toLowerCase();
    let counter = existingDrafts.filter((d) => d.type === type).length + 1;
    let candidateId = `${prefix}_channel_${counter}`;
    while (existingIds.has(candidateId)) {
        counter += 1;
        candidateId = `${prefix}_channel_${counter}`;
    }

    const sameTypeAddresses = existingDrafts.filter((d) => d.type === type).map((d) => d.address);
    const nextAddress = sameTypeAddresses.length > 0 ? Math.max(...sameTypeAddresses) + 1 : 0;

    return {
        uid: `new_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        isNew: true,
        channel_id: candidateId,
        name: `Канал ${type} #${counter}`,
        type,
        table: getDefaultTableForChannelType(type),
        alias: '',
        address: nextAddress,
        unit: type === 'AI' ? '' : '',
        hidden: false,
        min_val: 0,
        max_val: 100,
        k_address: 100,
        k_default: 1.0,
        b_address: 102,
        b_default: 0.0,
    };
}

/**
 * Применяет полный список черновиков каналов (включая добавленные, удаленные и изменившие тип)
 * к конфигурации устройства. Выполняет валидацию уникальности и корректности ID каналов.
 */
export function applyChannelEditsToDevice(
    device: IDeviceConfigCompat,
    drafts: readonly IChannelEditDraft[],
): IDeviceConfigCompat {
    const existingChannels = Array.isArray(device.channels) ? device.channels : [];
    const existingById = new Map(existingChannels.map((c) => [c.channel_id, c]));
    const seenIds = new Set<string>();

    const updatedChannels: IChannel[] = drafts.map((draft, index) => {
        const trimmedId = draft.channel_id.trim();
        if (!trimmedId) {
            throw new Error(`Укажите непустой ID для канала №${index + 1}`);
        }
        if (seenIds.has(trimmedId)) {
            throw new Error(`Дублирующийся ID канала: «${trimmedId}»`);
        }
        seenIds.add(trimmedId);

        const prevChannel = existingById.get(trimmedId);
        const trimmedName = draft.name.trim() || trimmedId;
        const trimmedAlias = draft.alias.trim();
        const trimmedUnit = draft.unit.trim();
        const safeAddress = Math.max(
            0,
            Math.min(65535, Number.isFinite(draft.address) ? Math.trunc(draft.address) : 0),
        );

        if (draft.type === 'DI' || draft.type === 'DO') {
            const digitalTable: DigitalRegisterTable =
                draft.table === 'discrete_inputs' || draft.table === 'coils'
                    ? draft.table
                    : draft.type === 'DI'
                      ? 'discrete_inputs'
                      : 'coils';

            const digitalChannel: IDigitalChannel = {
                ...(prevChannel && prevChannel.type === draft.type ? prevChannel : {}),
                channel_id: trimmedId,
                name: trimmedName,
                alias: trimmedAlias || null,
                type: draft.type,
                table: digitalTable,
                address: safeAddress,
                unit: trimmedUnit || null,
                hidden: Boolean(draft.hidden),
                modbus: {
                    table: digitalTable,
                    address: safeAddress,
                    data_type: 'bool',
                },
            };
            return digitalChannel;
        }

        // Тип канала AI
        const analogTable: AnalogRegisterTable =
            draft.table === 'input_registers' || draft.table === 'holding_registers'
                ? draft.table
                : 'input_registers';

        const prevAnalog = prevChannel && isAnalogChannel(prevChannel) ? prevChannel : undefined;

        const minVal = Number.isFinite(draft.min_val) ? draft.min_val : 0;
        const maxVal = Number.isFinite(draft.max_val) ? draft.max_val : 100;
        const kAddress = Math.max(
            0,
            Math.min(65535, Number.isFinite(draft.k_address) ? Math.trunc(draft.k_address) : 100),
        );
        const bAddress = Math.max(
            0,
            Math.min(65535, Number.isFinite(draft.b_address) ? Math.trunc(draft.b_address) : 102),
        );
        const kDefault = Number.isFinite(draft.k_default) ? draft.k_default : 1.0;
        const bDefault = Number.isFinite(draft.b_default) ? draft.b_default : 0.0;

        const analogChannel: IAnalogChannel = {
            ...(prevAnalog || {}),
            channel_id: trimmedId,
            name: trimmedName,
            alias: trimmedAlias || null,
            type: 'AI',
            table: analogTable,
            address: safeAddress,
            unit: trimmedUnit,
            hidden: Boolean(draft.hidden),
            modbus: {
                ...(prevAnalog?.modbus || {}),
                table: analogTable,
                address: safeAddress,
                data_type: prevAnalog?.modbus?.data_type || 'uint16',
            },
            physical_range: {
                min_val: minVal,
                max_val: maxVal,
                unit: trimmedUnit,
                raw_min: prevAnalog?.physical_range?.raw_min ?? 0,
                raw_max: prevAnalog?.physical_range?.raw_max ?? 65535,
            },
            coefficients: {
                k: {
                    table: 'holding_registers',
                    address: kAddress,
                    data_type: 'float32',
                    default_value: kDefault,
                },
                b: {
                    table: 'holding_registers',
                    address: bAddress,
                    data_type: 'float32',
                    default_value: bDefault,
                },
            },
        };
        return analogChannel;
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
 * из статической конфигурации (вложенной или плоской DTO) и рантайм-метаданных.
 */
export function extractConnectionInfo(
    device: IDeviceConfigCompat,
    runtimeEndpoint?: string,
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
            err,
        );
    }

    return connectionInfo;
}
