import {
    DEFAULT_TWIN_TYPE,
    type DTDLSchemaType,
    type IDigitalTwin,
    type IDTDLTelemetry,
} from '../types/digitalTwin';
import type { IKeyValueDraftItem } from '../components/ui';

export interface TelemetryDraft {
    readonly id: string;
    name: string;
    label: string;
    schema: DTDLSchemaType;
    unit: string;
    device_id: string;
    channel_id: string;
    metaDrafts: IKeyValueDraftItem[];
}

/** Совместимость с предыдущим именем интерфейса */
export type ChannelBindingDraft = TelemetryDraft;

export interface RelationDraft {
    readonly id: string;
    relation_type: string;
    target_twin_id: string;
}

export interface TwinDraftValidationInput {
    readonly twinId: string;
    readonly name: string;
    readonly type: string;
    readonly dtdlModelId?: string;
    readonly description: string;
    readonly propertyDrafts: readonly IKeyValueDraftItem[];
    readonly channelDrafts: readonly TelemetryDraft[];
    readonly relationDrafts: readonly RelationDraft[];
    readonly isCreateMode: boolean;
    readonly existingTwinIds: readonly string[];
    readonly existingComponents?: Record<string, any>;
}

export interface TwinValidationResult {
    readonly error: string | null;
    readonly twin: IDigitalTwin | null;
}

const DTMI_REGEX = /^dtmi:[a-zA-Z0-9_:-]+;[0-9]+$/;

/**
 * Валидирует черновик цифрового двойника и формирует канонический DTDL v2.0 DTO.
 */
export function validateAndBuildTwinDto(input: TwinDraftValidationInput): TwinValidationResult {
    const cleanedTwinId = input.twinId.trim();
    const cleanedName = input.name.trim();
    const cleanedType = input.type.trim() || DEFAULT_TWIN_TYPE;

    if (!cleanedTwinId) {
        return {
            error: 'Укажите уникальный идентификатор двойника (twin_id).',
            twin: null,
        };
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(cleanedTwinId)) {
        return {
            error: 'Идентификатор twin_id может содержать только латинские буквы, цифры, дефис и подчеркивание.',
            twin: null,
        };
    }
    if (!cleanedName) {
        return {
            error: 'Укажите наименование цифрового двойника.',
            twin: null,
        };
    }

    if (
        input.isCreateMode &&
        input.existingTwinIds.some((id) => id.toLowerCase() === cleanedTwinId.toLowerCase())
    ) {
        return {
            error: `Цифровой двойник с идентификатором «${cleanedTwinId}» уже существует.`,
            twin: null,
        };
    }

    const dtdlModelId = input.dtdlModelId?.trim() || `dtmi:miniscada:models:${cleanedType};2`;
    if (!DTMI_REGEX.test(dtdlModelId)) {
        return {
            error: `Невалидный DTMI идентификатор «${dtdlModelId}». Формат: dtmi:miniscada:models:<тип>;2`,
            twin: null,
        };
    }

    // 1. Паспортные свойства
    const desiredProps: Record<string, { value: any; schema?: DTDLSchemaType; unit?: string }> = {};
    const reportedProps: Record<string, { value: any; schema?: DTDLSchemaType; unit?: string }> = {};

    for (const p of input.propertyDrafts) {
        const k = p.key.trim();
        const v = p.value.trim();
        if (k) {
            desiredProps[k] = { value: v, schema: 'string' };
            reportedProps[k] = { value: v, schema: 'string' };
        }
    }

    // 2. Валидация потоков DTDL телеметрии
    const telemetry: IDTDLTelemetry[] = [];
    const flatChannels: ITwinChannelBinding[] = [];
    const seenNames = new Set<string>();

    for (let i = 0; i < input.channelDrafts.length; i += 1) {
        const ch = input.channelDrafts[i];
        const devId = ch.device_id.trim();
        const chId = ch.channel_id.trim();
        const tName = ch.name.trim() || chId || `telemetry_${i + 1}`;

        if (!devId || !chId) {
            return {
                error: `В потоке телеметрии №${i + 1} необходимо выбрать устройство и канал.`,
                twin: null,
            };
        }

        if (seenNames.has(tName.toLowerCase())) {
            return {
                error: `Поток телеметрии с именем «${tName}» дублируется. Имена потоков должны быть уникальными.`,
                twin: null,
            };
        }
        seenNames.add(tName.toLowerCase());

        const schema = ch.schema || (chId.startsWith('di_') ? 'boolean' : 'double');
        const unit = ch.unit.trim() || undefined;
        const label = ch.label.trim() || undefined;

        const meta: Record<string, string> = {};
        for (const m of ch.metaDrafts || []) {
            const mk = m.key.trim();
            const mv = m.value.trim();
            if (mk && mv) {
                meta[mk] = mv;
            }
        }

        telemetry.push({
            name: tName,
            ...(label ? { label } : {}),
            schema,
            ...(unit ? { unit } : {}),
            binding: { device_id: devId, channel_id: chId },
        });

    }

    // 3. Валидация связей (Relationships)
    const relationships: Array<{ name: string; target_twin_id: string; properties?: Record<string, unknown> }> = [];

    for (const rel of input.relationDrafts) {
        const rType = rel.relation_type.trim();
        const targetId = rel.target_twin_id.trim();
        if (!rType || !targetId) continue;
        if (targetId === cleanedTwinId) {
            return {
                error: 'Цифровой двойник не может ссылаться сам на себя в блоке связей.',
                twin: null,
            };
        }
        relationships.push({
            name: rType,
            target_twin_id: targetId,
            properties: {},
        });
    }

    const updatedTwin: IDigitalTwin = {
        schema_version: '2.0',
        twin_id: cleanedTwinId,
        name: cleanedName,
        dtdl_model_id: dtdlModelId,
        type: cleanedType,
        ...(input.description.trim() ? { description: input.description.trim() } : {}),
        telemetry,
        properties: {
            desired: desiredProps,
            reported: reportedProps,
        },
        components: input.existingComponents || {},
        relationships,
    };

    return { error: null, twin: updatedTwin };
}
