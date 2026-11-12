/**
 * Типы данных и функции нормализации для сущности «Цифровой двойник» (Digital Twin).
 */

export type TwinNodeType = 'equipment' | 'tank' | 'warehouse' | 'conveyor' | 'custom';

export interface ITwinChannelBinding {
    /** Логическая роль / ключ параметра в рамках двойника (например, discharge_pressure) */
    readonly role: string;
    /** Идентификатор физического устройства-источника */
    readonly device_id: string;
    /** Идентификатор канала в источнике */
    readonly channel_id: string;
    /** Пользовательское наименование параметра в контексте двойника */
    readonly label?: string;
    /** Произвольные метаданные, навешенные на канал внутри двойника (группа, уставки, теги) */
    readonly meta?: Record<string, string>;
}

export interface ITwinRelation {
    /** Тип связи (feeds_into, is_part_of, consumes_from, depends_on) */
    readonly relation_type: string;
    /** ID целевого цифрового двойника */
    readonly target_twin_id: string;
}

export interface IDigitalTwin {
    readonly schema_version?: string;
    readonly twin_id: string;
    readonly name: string;
    readonly type: TwinNodeType | string;
    readonly description?: string;
    /** Паспортные / статические метаданные двойника (Key-Value) */
    readonly properties: Record<string, string | number | boolean>;
    /** Сгруппированные каналы с метаданными */
    readonly channels: readonly ITwinChannelBinding[];
    /** Связи с другими цифровыми двойниками */
    readonly relations: readonly ITwinRelation[];
}

export const DEFAULT_TWIN_TYPE: TwinNodeType = 'equipment';
export const DEFAULT_RELATION_TYPE = 'feeds_into';
export const DEFAULT_TWIN_GROUP = 'Основная';

export const TWIN_TYPE_LABELS: Record<string, string> = {
    equipment: 'Оборудование / Агрегат',
    tank: 'Резервуар / Контур',
    warehouse: 'Склад / Хранилище',
    conveyor: 'Конвейер / Линия',
    custom: 'Пользовательский узел',
};

export const TWIN_RELATION_LABELS: Record<string, string> = {
    feeds_into: 'Подает в (feeds_into)',
    consumes_from: 'Потребляет из (consumes_from)',
    is_part_of: 'Входит в состав (is_part_of)',
    depends_on: 'Зависит от (depends_on)',
};

/**
 * Нормализует сырой JSON-объект цифрового двойника к строгому интерфейсу IDigitalTwin.
 * Поддерживает как массив `channels`, так и словарь `telemetry`.
 */
export function normalizeDigitalTwinConfig(raw: unknown): IDigitalTwin | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return null;
    }

    const obj = raw as Record<string, unknown>;
    const twinId = typeof obj.twin_id === 'string' ? obj.twin_id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';

    if (!twinId || !name) {
        return null;
    }

    const type =
        typeof obj.type === 'string' && obj.type.trim().length > 0 ? obj.type.trim() : 'equipment';

    const description =
        typeof obj.description === 'string' && obj.description.trim().length > 0
            ? obj.description.trim()
            : undefined;

    const properties: Record<string, string | number | boolean> = {};
    if (obj.properties && typeof obj.properties === 'object' && !Array.isArray(obj.properties)) {
        for (const [k, v] of Object.entries(obj.properties as Record<string, unknown>)) {
            if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
                properties[k] = v;
            } else if (v !== null && v !== undefined) {
                properties[k] = String(v);
            }
        }
    }

    const channels: ITwinChannelBinding[] = [];

    if (Array.isArray(obj.channels)) {
        obj.channels.forEach((item, idx) => {
            if (!item || typeof item !== 'object') return;
            const ch = item as Record<string, unknown>;
            const deviceId = typeof ch.device_id === 'string' ? ch.device_id.trim() : '';
            const channelId = typeof ch.channel_id === 'string' ? ch.channel_id.trim() : '';
            if (!deviceId || !channelId) return;

            const role =
                typeof ch.role === 'string' && ch.role.trim().length > 0
                    ? ch.role.trim()
                    : channelId || `param_${idx + 1}`;
            const label =
                typeof ch.label === 'string' && ch.label.trim().length > 0
                    ? ch.label.trim()
                    : undefined;

            const meta: Record<string, string> = {};
            if (ch.meta && typeof ch.meta === 'object' && !Array.isArray(ch.meta)) {
                for (const [mk, mv] of Object.entries(ch.meta as Record<string, unknown>)) {
                    if (mv !== null && mv !== undefined && String(mv).trim() !== '') {
                        meta[mk] = String(mv);
                    }
                }
            }

            channels.push({
                role,
                device_id: deviceId,
                channel_id: channelId,
                ...(label ? { label } : {}),
                ...(Object.keys(meta).length > 0 ? { meta } : {}),
            });
        });
    } else if (
        obj.telemetry &&
        typeof obj.telemetry === 'object' &&
        !Array.isArray(obj.telemetry)
    ) {
        for (const [roleKey, bindingRaw] of Object.entries(
            obj.telemetry as Record<string, unknown>,
        )) {
            if (!bindingRaw || typeof bindingRaw !== 'object') continue;
            const b = bindingRaw as Record<string, unknown>;
            const deviceId = typeof b.device_id === 'string' ? b.device_id.trim() : '';
            const channelId = typeof b.channel_id === 'string' ? b.channel_id.trim() : '';
            if (!deviceId || !channelId) continue;

            const label =
                typeof b.label === 'string' && b.label.trim().length > 0
                    ? b.label.trim()
                    : undefined;

            const meta: Record<string, string> = {};
            if (b.meta && typeof b.meta === 'object' && !Array.isArray(b.meta)) {
                for (const [mk, mv] of Object.entries(b.meta as Record<string, unknown>)) {
                    if (mv !== null && mv !== undefined && String(mv).trim() !== '') {
                        meta[mk] = String(mv);
                    }
                }
            }

            channels.push({
                role: roleKey,
                device_id: deviceId,
                channel_id: channelId,
                ...(label ? { label } : {}),
                ...(Object.keys(meta).length > 0 ? { meta } : {}),
            });
        }
    }

    const relations: ITwinRelation[] = [];
    if (Array.isArray(obj.relations)) {
        for (const relItem of obj.relations) {
            if (!relItem || typeof relItem !== 'object') continue;
            const r = relItem as Record<string, unknown>;
            const relType = typeof r.relation_type === 'string' ? r.relation_type.trim() : '';
            const targetId = typeof r.target_twin_id === 'string' ? r.target_twin_id.trim() : '';
            if (relType && targetId && targetId !== twinId) {
                relations.push({
                    relation_type: relType,
                    target_twin_id: targetId,
                });
            }
        }
    }

    return {
        schema_version: typeof obj.schema_version === 'string' ? obj.schema_version : '1.0',
        twin_id: twinId,
        name,
        type,
        ...(description ? { description } : {}),
        properties,
        channels,
        relations,
    };
}

/**
 * Разбирает произвольный JSON (одиночный двойник, массив двойников или `{ twins: [...] }`).
 */
export function parseDigitalTwinsJsonPayload(raw: unknown): IDigitalTwin[] {
    const candidates: unknown[] = [];

    if (Array.isArray(raw)) {
        candidates.push(...raw);
    } else if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        if (Array.isArray(obj.twins)) {
            candidates.push(...obj.twins);
        } else {
            candidates.push(obj);
        }
    }

    const result: IDigitalTwin[] = [];
    for (const item of candidates) {
        const normalized = normalizeDigitalTwinConfig(item);
        if (normalized) {
            result.push(normalized);
        }
    }
    return result;
}
