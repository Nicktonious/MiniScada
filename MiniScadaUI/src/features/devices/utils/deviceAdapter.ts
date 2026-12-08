import {
    isAnalogChannel,
    MODBUS_ADDRESS_MAX,
    MODBUS_ADDRESS_MIN,
    REGISTER_TABLES_BY_CHANNEL_TYPE,
    type IChannel,
    type IDigitalChannel,
    type IAnalogChannel,
    type IDeviceConfig,
    type ChannelType,
    type RegisterTable,
    type DigitalRegisterTable,
    type AnalogRegisterTable,
} from '../../../types/index.ts';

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
 * Черновик редактирования канала в карточке устройства.
 */
export interface IChannelEditDraft {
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
 * Извлекает нормализованную таблицу, адрес регистра и единицу измерения канала,
 * учитывая как вложенный блок `modbus` / `physical_range`, так и плоские поля DTO.
 */
export function getChannelModbusMeta(ch: IChannel): IChannelModbusMeta {
    const address = ch.modbus?.address ?? ch.address ?? 0;
    const table: RegisterTable = ch.modbus?.table || ch.table || getDefaultTableForChannelType(ch.type);
    const unit = (isAnalogChannel(ch) && ch.physical_range?.unit) || ch.unit || '';

    return { table, address, unit };
}

/**
 * Проверяет, включена ли конфигурация устройства для опроса.
 */
export function isDeviceConfigEnabled(device?: IDeviceConfig | null): boolean {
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
    device: IDeviceConfig,
    enabled: boolean,
): IDeviceConfig {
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
export function parseUploadedDeviceConfigs(rawData: unknown): IDeviceConfig[] {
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

    const parsed: IDeviceConfig[] = [];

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
            ...(obj as unknown as IDeviceConfig),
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
export function extractConnectionInfo(device: IDeviceConfig): IDeviceConnectionInfo {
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

/**
 * Извлекает список черновиков редактирования каналов из конфигурации устройства.
 */
export function extractChannelEditDrafts(device: IDeviceConfig): IChannelEditDraft[] {
    const channels = Array.isArray(device.channels) ? device.channels : [];
    return channels.map((ch, idx) => {
        const { table, address, unit } = getChannelModbusMeta(ch);
        const analog = isAnalogChannel(ch);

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
            min_val: analog && ch.physical_range ? ch.physical_range.min_val : 0,
            max_val: analog && ch.physical_range ? ch.physical_range.max_val : 100,
            k_address: analog && ch.coefficients?.k ? ch.coefficients.k.address : 100,
            k_default: analog && ch.coefficients?.k ? ch.coefficients.k.default_value : 1.0,
            b_address: analog && ch.coefficients?.b ? ch.coefficients.b.address : 102,
            b_default: analog && ch.coefficients?.b ? ch.coefficients.b.default_value : 0.0,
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
        unit: '',
        hidden: false,
        min_val: 0,
        max_val: 100,
        k_address: 100,
        k_default: 1.0,
        b_address: 102,
        b_default: 0.0,
    };
}

function clampRegisterAddress(val: number, fallback = MODBUS_ADDRESS_MIN): number {
    return Math.max(
        MODBUS_ADDRESS_MIN,
        Math.min(MODBUS_ADDRESS_MAX, Number.isFinite(val) ? Math.trunc(val) : fallback),
    );
}

/**
 * Применяет полный список черновиков каналов к конфигурации устройства.
 */
export function applyChannelEditsToDevice(
    device: IDeviceConfig,
    drafts: readonly IChannelEditDraft[],
): IDeviceConfig {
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
        const safeAddress = clampRegisterAddress(draft.address, 0);

        if (draft.type === 'DI' || draft.type === 'DO') {
            const validDigitalTables = REGISTER_TABLES_BY_CHANNEL_TYPE[draft.type] as readonly DigitalRegisterTable[];
            const digitalTable: DigitalRegisterTable = validDigitalTables.includes(draft.table as DigitalRegisterTable)
                ? (draft.table as DigitalRegisterTable)
                : validDigitalTables[0];

            const digitalChannel: IDigitalChannel = {
                ...(prevChannel && prevChannel.type === draft.type ? prevChannel : {}),
                channel_id: trimmedId,
                name: trimmedName,
                alias: trimmedAlias || null,
                type: draft.type,
                hidden: Boolean(draft.hidden),
                modbus: {
                    table: digitalTable,
                    address: safeAddress,
                    data_type: 'bool',
                },
            };
            return digitalChannel;
        }

        const validAnalogTables = REGISTER_TABLES_BY_CHANNEL_TYPE.AI as readonly AnalogRegisterTable[];
        const analogTable: AnalogRegisterTable = validAnalogTables.includes(draft.table as AnalogRegisterTable)
            ? (draft.table as AnalogRegisterTable)
            : validAnalogTables[0];

        const prevAnalog = prevChannel && isAnalogChannel(prevChannel) ? prevChannel : undefined;
        const minVal = Number.isFinite(draft.min_val) ? draft.min_val : 0;
        const maxVal = Number.isFinite(draft.max_val) ? draft.max_val : 100;
        const kAddress = clampRegisterAddress(draft.k_address, 100);
        const bAddress = clampRegisterAddress(draft.b_address, 102);
        const kDefault = Number.isFinite(draft.k_default) ? draft.k_default : 1.0;
        const bDefault = Number.isFinite(draft.b_default) ? draft.b_default : 0.0;

        const analogChannel: IAnalogChannel = {
            ...(prevAnalog || {}),
            channel_id: trimmedId,
            name: trimmedName,
            alias: trimmedAlias || null,
            type: 'AI',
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
