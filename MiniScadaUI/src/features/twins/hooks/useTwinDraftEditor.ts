import { useCallback, useState } from 'react';
import type { IDeviceConfig } from '../../../types';
import {
    DEFAULT_RELATION_TYPE,
    DEFAULT_TWIN_TYPE,
    type DTDLSchemaType,
    type IDigitalTwin,
} from '../../../types/digitalTwin';
import type { IKeyValueDraftItem } from '../../../components/ui';
import {
    validateAndBuildTwinDto,
    type RelationDraft,
    type TelemetryDraft,
    type TwinValidationResult,
} from '../utils/twinDraftValidation';

export type { RelationDraft, TelemetryDraft as ChannelBindingDraft, TwinValidationResult };

export interface UseTwinDraftEditorOptions {
    readonly initialTwin: IDigitalTwin;
    readonly isCreateMode: boolean;
    readonly existingTwinIds: readonly string[];
    readonly devices: readonly IDeviceConfig[];
}

function createUid(prefix: string): string {
    return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now()}`;
}

export function useTwinDraftEditor({
    initialTwin,
    isCreateMode,
    existingTwinIds,
    devices,
}: UseTwinDraftEditorOptions) {
    const initialType = initialTwin.type || DEFAULT_TWIN_TYPE;
    const [twinId, setTwinId] = useState(initialTwin.twin_id);
    const [name, setName] = useState(initialTwin.name);
    const [type, setType] = useState<string>(initialType);
    const [dtdlModelId, setDtdlModelId] = useState<string>(
        initialTwin.dtdl_model_id || `dtmi:miniscada:models:${initialType};2`,
    );
    const [description, setDescription] = useState(initialTwin.description || '');

    const handleTypeChange = useCallback(
        (newType: string) => {
            setType(newType);
            // Если DTMI был дефолтным для прошлого типа, обновляем суффикс
            setDtdlModelId((prev) => {
                if (prev.startsWith('dtmi:miniscada:models:')) {
                    return `dtmi:miniscada:models:${newType};2`;
                }
                return prev;
            });
        },
        [],
    );

    const [propertyDrafts, setPropertyDrafts] = useState<IKeyValueDraftItem[]>(() => {
        const rawProps = initialTwin.properties || {};
        const entries: Array<[string, any]> = [];

        if ('desired' in rawProps || 'reported' in rawProps) {
            const desired = (rawProps as any).desired || {};
            for (const [k, v] of Object.entries(desired)) {
                entries.push([k, (v as any)?.value ?? '']);
            }
        } else {
            for (const [k, v] of Object.entries(rawProps)) {
                entries.push([k, v]);
            }
        }

        return entries.map(([key, val]) => ({
            id: createUid('prop'),
            key,
            value: String(val),
        }));
    });

    const [channelDrafts, setChannelDrafts] = useState<TelemetryDraft[]>(() => {
        return (initialTwin.telemetry || []).map((t) => ({
            id: createUid('tel'),
            name: t.name,
            label: t.label || '',
            schema: t.schema || 'double',
            unit: t.unit || '',
            device_id: t.binding.device_id,
            channel_id: t.binding.channel_id,
            metaDrafts: [],
        }));
    });

    const [relationDrafts, setRelationDrafts] = useState<RelationDraft[]>(() => {
        return (initialTwin.relationships || []).map((rel) => ({
            id: createUid('rel'),
            relation_type: rel.name || DEFAULT_RELATION_TYPE,
            target_twin_id: rel.target_twin_id,
        }));
    });

    const handleAddProperty = useCallback(() => {
        setPropertyDrafts((prev) => [...prev, { id: createUid('prop'), key: '', value: '' }]);
    }, []);

    const handleUpdateProperty = useCallback((id: string, field: 'key' | 'value', val: string) => {
        setPropertyDrafts((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: val } : p)));
    }, []);

    const handleRemoveProperty = useCallback((id: string) => {
        setPropertyDrafts((prev) => prev.filter((p) => p.id !== id));
    }, []);

    const handleAddChannelBinding = useCallback(() => {
        const firstDev = devices[0];
        const firstCh = firstDev?.channels?.[0];
        const defaultName = firstCh?.channel_id || `telemetry_${channelDrafts.length + 1}`;
        const defaultLabel = firstCh?.alias || firstCh?.name || '';
        const defaultSchema: DTDLSchemaType = firstCh?.channel_id?.startsWith('di_')
            ? 'boolean'
            : 'double';

        setChannelDrafts((prev) => [
            ...prev,
            {
                id: createUid('tel'),
                name: defaultName,
                label: defaultLabel,
                schema: defaultSchema,
                unit: '',
                device_id: firstDev?.device_id || '',
                channel_id: firstCh?.channel_id || '',
                metaDrafts: [],
            },
        ]);
    }, [devices, channelDrafts.length]);

    const handleDeviceChangeForBinding = useCallback(
        (draftId: string, newDeviceId: string) => {
            const dev = devices.find((d) => d.device_id === newDeviceId);
            const firstCh = dev?.channels?.[0];
            const defaultSchema: DTDLSchemaType = firstCh?.channel_id?.startsWith('di_')
                ? 'boolean'
                : 'double';

            setChannelDrafts((prev) =>
                prev.map((ch) => {
                    if (ch.id !== draftId) return ch;
                    return {
                        ...ch,
                        device_id: newDeviceId,
                        channel_id: firstCh?.channel_id || '',
                        name: ch.name || firstCh?.channel_id || '',
                        label: firstCh?.alias || firstCh?.name || ch.label,
                        schema: defaultSchema,
                    };
                }),
            );
        },
        [devices],
    );

    const handleChannelChangeForBinding = useCallback(
        (draftId: string, deviceId: string, newChannelId: string) => {
            const dev = devices.find((d) => d.device_id === deviceId);
            const targetCh = dev?.channels?.find((c) => c.channel_id === newChannelId);
            const defaultSchema: DTDLSchemaType = newChannelId.startsWith('di_') ? 'boolean' : 'double';

            setChannelDrafts((prev) =>
                prev.map((ch) => {
                    if (ch.id !== draftId) return ch;
                    return {
                        ...ch,
                        channel_id: newChannelId,
                        name: newChannelId,
                        label: targetCh?.alias || targetCh?.name || ch.label,
                        schema: defaultSchema,
                    };
                }),
            );
        },
        [devices],
    );

    const handleUpdateBindingField = useCallback(
        (draftId: string, field: 'name' | 'label' | 'schema' | 'unit' | 'role', val: string) => {
            setChannelDrafts((prev) =>
                prev.map((ch) => {
                    if (ch.id !== draftId) return ch;
                    // Поддержка role как алиаса name
                    const targetField = field === 'role' ? 'name' : field;
                    return { ...ch, [targetField]: val };
                }),
            );
        },
        [],
    );

    const handleRemoveChannelBinding = useCallback((draftId: string) => {
        setChannelDrafts((prev) => prev.filter((ch) => ch.id !== draftId));
    }, []);

    const handleAddChannelMeta = useCallback((draftId: string) => {
        setChannelDrafts((prev) =>
            prev.map((ch) =>
                ch.id === draftId
                    ? {
                          ...ch,
                          metaDrafts: [
                              ...ch.metaDrafts,
                              { id: createUid('meta'), key: '', value: '' },
                          ],
                      }
                    : ch,
            ),
        );
    }, []);

    const handleUpdateChannelMeta = useCallback(
        (draftId: string, metaId: string, field: 'key' | 'value', val: string) => {
            setChannelDrafts((prev) =>
                prev.map((ch) =>
                    ch.id === draftId
                        ? {
                              ...ch,
                              metaDrafts: ch.metaDrafts.map((m) =>
                                  m.id === metaId ? { ...m, [field]: val } : m,
                              ),
                          }
                        : ch,
                ),
            );
        },
        [],
    );

    const handleRemoveChannelMeta = useCallback((draftId: string, metaId: string) => {
        setChannelDrafts((prev) =>
            prev.map((ch) =>
                ch.id === draftId
                    ? {
                          ...ch,
                          metaDrafts: ch.metaDrafts.filter((m) => m.id !== metaId),
                      }
                    : ch,
            ),
        );
    }, []);

    const handleAddRelation = useCallback(() => {
        const otherTwinId = existingTwinIds.find((id) => id !== twinId.trim()) || '';
        setRelationDrafts((prev) => [
            ...prev,
            {
                id: createUid('rel'),
                relation_type: DEFAULT_RELATION_TYPE,
                target_twin_id: otherTwinId,
            },
        ]);
    }, [existingTwinIds, twinId]);

    const handleUpdateRelation = useCallback(
        (id: string, field: 'relation_type' | 'target_twin_id', val: string) => {
            setRelationDrafts((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: val } : r)));
        },
        [],
    );

    const handleRemoveRelation = useCallback((id: string) => {
        setRelationDrafts((prev) => prev.filter((r) => r.id !== id));
    }, []);

    const buildAndValidateDto = useCallback((): TwinValidationResult => {
        return validateAndBuildTwinDto({
            twinId,
            name,
            type,
            dtdlModelId,
            description,
            propertyDrafts,
            channelDrafts,
            relationDrafts,
            isCreateMode,
            existingTwinIds,
            existingComponents: initialTwin.components,
        });
    }, [
        twinId,
        name,
        type,
        dtdlModelId,
        description,
        isCreateMode,
        existingTwinIds,
        propertyDrafts,
        channelDrafts,
        relationDrafts,
        initialTwin.components,
    ]);

    return {
        state: {
            twinId,
            name,
            type,
            dtdlModelId,
            description,
            propertyDrafts,
            channelDrafts,
            relationDrafts,
        },
        actions: {
            setTwinId,
            setName,
            setType: handleTypeChange,
            setDtdlModelId,
            setDescription,
            handleAddProperty,
            handleUpdateProperty,
            handleRemoveProperty,
            handleAddChannelBinding,
            handleDeviceChangeForBinding,
            handleChannelChangeForBinding,
            handleUpdateBindingField,
            handleRemoveChannelBinding,
            handleAddChannelMeta,
            handleUpdateChannelMeta,
            handleRemoveChannelMeta,
            handleAddRelation,
            handleUpdateRelation,
            handleRemoveRelation,
            buildAndValidateDto,
        },
    };
}
