import {
    DEFAULT_TWIN_TYPE,
    type IDigitalTwin,
    type ITwinChannelBinding,
    type ITwinRelation,
} from '../types/digitalTwin';
import type { IKeyValueDraftItem } from '../components/ui';

export interface ChannelBindingDraft {
    readonly id: string;
    role: string;
    device_id: string;
    channel_id: string;
    label: string;
    metaDrafts: IKeyValueDraftItem[];
}

export interface RelationDraft {
    readonly id: string;
    relation_type: string;
    target_twin_id: string;
}

export interface TwinDraftValidationInput {
    readonly twinId: string;
    readonly name: string;
    readonly type: string;
    readonly description: string;
    readonly propertyDrafts: readonly IKeyValueDraftItem[];
    readonly channelDrafts: readonly ChannelBindingDraft[];
    readonly relationDrafts: readonly RelationDraft[];
    readonly isCreateMode: boolean;
    readonly existingTwinIds: readonly string[];
}

export interface TwinValidationResult {
    readonly error: string | null;
    readonly twin: IDigitalTwin | null;
}

/**
 * Валидирует состояние черновика цифрового двойника и формирует канонический DTO IDigitalTwin.
 */
export function validateAndBuildTwinDto(input: TwinDraftValidationInput): TwinValidationResult {
    const cleanedTwinId = input.twinId.trim();
    const cleanedName = input.name.trim();

    if (!cleanedTwinId) {
        return {
            error: 'Укажите уникальный идентификатор двойника (twin_id).',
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

    const properties: Record<string, string> = {};
    for (const p of input.propertyDrafts) {
        const k = p.key.trim();
        const v = p.value.trim();
        if (k) {
            properties[k] = v;
        }
    }

    const channels: ITwinChannelBinding[] = [];
    for (let i = 0; i < input.channelDrafts.length; i += 1) {
        const ch = input.channelDrafts[i];
        const devId = ch.device_id.trim();
        const chId = ch.channel_id.trim();
        const role = ch.role.trim() || chId || `param_${i + 1}`;
        if (!devId || !chId) {
            return {
                error: `В привязке канала №${i + 1} необходимо выбрать устройство и канал.`,
                twin: null,
            };
        }

        const meta: Record<string, string> = {};
        for (const m of ch.metaDrafts) {
            const mk = m.key.trim();
            const mv = m.value.trim();
            if (mk && mv) {
                meta[mk] = mv;
            }
        }

        channels.push({
            role,
            device_id: devId,
            channel_id: chId,
            ...(ch.label.trim() ? { label: ch.label.trim() } : {}),
            ...(Object.keys(meta).length > 0 ? { meta } : {}),
        });
    }

    const relations: ITwinRelation[] = [];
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
        relations.push({
            relation_type: rType,
            target_twin_id: targetId,
        });
    }

    const updatedTwin: IDigitalTwin = {
        schema_version: '1.0',
        twin_id: cleanedTwinId,
        name: cleanedName,
        type: input.type.trim() || DEFAULT_TWIN_TYPE,
        ...(input.description.trim() ? { description: input.description.trim() } : {}),
        properties,
        channels,
        relations,
    };

    return { error: null, twin: updatedTwin };
}
