import { useCallback, useState } from 'react';
import type { ChannelType, IDeviceConfig } from '../types';
import {
    applyChannelEditsToDevice,
    createEmptyChannelDraft,
    extractChannelEditDrafts,
    getDefaultTableForChannelType,
    type IChannelEditDraft,
} from '../utils/deviceAdapter';

export interface UseDeviceChannelDraftsOptions {
    readonly device: IDeviceConfig;
    readonly onSave: (updatedDevice: IDeviceConfig) => Promise<void> | void;
}

export function useDeviceChannelDrafts({ device, onSave }: UseDeviceChannelDraftsOptions) {
    const [drafts, setDrafts] = useState<IChannelEditDraft[]>(() =>
        extractChannelEditDrafts(device),
    );
    const [isSaving, setIsSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const updateChannelDraft = useCallback((uid: string, patch: Partial<IChannelEditDraft>) => {
        setDrafts((prev) => prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item)));
    }, []);

    const handleChannelTypeChange = useCallback((uid: string, nextType: ChannelType) => {
        setDrafts((prev) =>
            prev.map((item) =>
                item.uid === uid
                    ? {
                          ...item,
                          type: nextType,
                          table: getDefaultTableForChannelType(nextType),
                      }
                    : item,
            ),
        );
    }, []);

    const handleAddChannel = useCallback(() => {
        setErrorMessage('');
        setDrafts((prev) => [...prev, createEmptyChannelDraft(prev, 'AI')]);
    }, []);

    const handleDeleteChannel = useCallback((uid: string) => {
        setErrorMessage('');
        setDrafts((prev) => prev.filter((item) => item.uid !== uid));
    }, []);

    const handleSave = useCallback(async () => {
        setErrorMessage('');
        setIsSaving(true);

        try {
            const updatedDevice = applyChannelEditsToDevice(device, drafts);
            await onSave(updatedDevice);
        } catch (err) {
            setErrorMessage(
                err instanceof Error ? err.message : 'Не удалось сохранить конфигурацию каналов',
            );
            setIsSaving(false);
        }
    }, [device, drafts, onSave]);

    return {
        drafts,
        isSaving,
        errorMessage,
        setErrorMessage,
        updateChannelDraft,
        handleChannelTypeChange,
        handleAddChannel,
        handleDeleteChannel,
        handleSave,
    };
}
