import { useCallback, useState } from 'react';
import type { IDeviceConfig } from '../types';
import {
    DEFAULT_RELATION_TYPE,
    DEFAULT_TWIN_GROUP,
    DEFAULT_TWIN_TYPE,
    type IDigitalTwin,
} from '../types/digitalTwin';
import type { IKeyValueDraftItem } from '../components/ui';
import {
    validateAndBuildTwinDto,
    type ChannelBindingDraft,
    type RelationDraft,
    type TwinValidationResult,
} from '../utils/twinDraftValidation';

export type { ChannelBindingDraft, RelationDraft, TwinValidationResult };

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
    const [twinId, setTwinId] = useState(initialTwin.twin_id);
    const [name, setName] = useState(initialTwin.name);
    const [type, setType] = useState<string>(initialTwin.type || DEFAULT_TWIN_TYPE);
    const [description, setDescription] = useState(initialTwin.description || '');

    const [propertyDrafts, setPropertyDrafts] = useState<IKeyValueDraftItem[]>(() =>
        Object.entries(initialTwin.properties || {}).map(([key, val]) => ({
            id: createUid('prop'),
            key,
            value: String(val),
        })),
    );

    const [channelDrafts, setChannelDrafts] = useState<ChannelBindingDraft[]>(() =>
        (initialTwin.channels || []).map((ch) => ({
            id: createUid('ch'),
            role: ch.role,
            device_id: ch.device_id,
            channel_id: ch.channel_id,
            label: ch.label || '',
            metaDrafts: Object.entries(ch.meta || {}).map(([mk, mv]) => ({
                id: createUid('meta'),
                key: mk,
                value: String(mv),
            })),
        })),
    );

    const [relationDrafts, setRelationDrafts] = useState<RelationDraft[]>(() =>
        (initialTwin.relations || []).map((rel) => ({
            id: createUid('rel'),
            relation_type: rel.relation_type,
            target_twin_id: rel.target_twin_id,
        })),
    );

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
        const defaultRole = firstCh?.channel_id || `param_${channelDrafts.length + 1}`;
        const defaultLabel = firstCh?.alias || firstCh?.name || '';

        setChannelDrafts((prev) => [
            ...prev,
            {
                id: createUid('ch'),
                role: defaultRole,
                device_id: firstDev?.device_id || '',
                channel_id: firstCh?.channel_id || '',
                label: defaultLabel,
                metaDrafts: [{ id: createUid('meta'), key: 'group', value: DEFAULT_TWIN_GROUP }],
            },
        ]);
    }, [devices, channelDrafts.length]);

    const handleDeviceChangeForBinding = useCallback(
        (draftId: string, newDeviceId: string) => {
            const dev = devices.find((d) => d.device_id === newDeviceId);
            const firstCh = dev?.channels?.[0];
            setChannelDrafts((prev) =>
                prev.map((ch) => {
                    if (ch.id !== draftId) return ch;
                    return {
                        ...ch,
                        device_id: newDeviceId,
                        channel_id: firstCh?.channel_id || '',
                        role: ch.role || firstCh?.channel_id || '',
                        label: firstCh?.alias || firstCh?.name || ch.label,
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
            setChannelDrafts((prev) =>
                prev.map((ch) => {
                    if (ch.id !== draftId) return ch;
                    return {
                        ...ch,
                        channel_id: newChannelId,
                        role: newChannelId,
                        label: targetCh?.alias || targetCh?.name || ch.label,
                    };
                }),
            );
        },
        [devices],
    );

    const handleUpdateBindingField = useCallback(
        (draftId: string, field: 'role' | 'label', val: string) => {
            setChannelDrafts((prev) =>
                prev.map((ch) => (ch.id === draftId ? { ...ch, [field]: val } : ch)),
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
            description,
            propertyDrafts,
            channelDrafts,
            relationDrafts,
            isCreateMode,
            existingTwinIds,
        });
    }, [
        twinId,
        name,
        type,
        description,
        isCreateMode,
        existingTwinIds,
        propertyDrafts,
        channelDrafts,
        relationDrafts,
    ]);

    return {
        state: {
            twinId,
            name,
            type,
            description,
            propertyDrafts,
            channelDrafts,
            relationDrafts,
        },
        actions: {
            setTwinId,
            setName,
            setType,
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
