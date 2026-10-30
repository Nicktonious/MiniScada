import { useCallback, useState, type FormEvent } from 'react';
import type { ChannelType } from '../../types';
import {
    applyChannelEditsToDevice,
    createEmptyChannelDraft,
    extractChannelEditDrafts,
    getDefaultTableForChannelType,
    type IChannelEditDraft,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import { AlertBanner, Button, EmptyState } from '../ui';
import ChannelDraftRow from './ChannelDraftRow';
import styles from './DeviceChannelEditor.module.css';

export interface IDeviceChannelEditorProps {
    /** Исходная конфигурация устройства */
    readonly device: IDeviceConfigCompat;
    /** Колбэк сохранения обновленной конфигурации устройства через REST API */
    readonly onSave: (updatedDevice: IDeviceConfigCompat) => Promise<void> | void;
    /** Колбэк отмены режима редактирования */
    readonly onCancel: () => void;
}

/**
 * Форма полной конфигурации каналов внутри карточки устройства (`DeviceCard`).
 */
export default function DeviceChannelEditor({
    device,
    onSave,
    onCancel,
}: IDeviceChannelEditorProps) {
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

    const handleAddChannel = () => {
        setErrorMessage('');
        setDrafts((prev) => [...prev, createEmptyChannelDraft(prev, 'AI')]);
    };

    const handleDeleteChannel = useCallback((uid: string) => {
        setErrorMessage('');
        setDrafts((prev) => prev.filter((item) => item.uid !== uid));
    }, []);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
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
    };

    return (
        <form
            className={styles.editorForm}
            onSubmit={handleSubmit}
        >
            <div className={styles.editorHeader}>
                <span className={styles.groupTitle}>Конфигурация каналов ({drafts.length})</span>

                <Button
                    variant="ghost"
                    size="sm"
                    disabled={isSaving}
                    onClick={handleAddChannel}
                >
                    + Добавить канал
                </Button>
            </div>

            {errorMessage && (
                <AlertBanner
                    variant="error"
                    onDismiss={() => setErrorMessage('')}
                >
                    {errorMessage}
                </AlertBanner>
            )}

            {drafts.length > 0 ? (
                <div className={styles.editorList}>
                    {drafts.map((ch, idx) => (
                        <ChannelDraftRow
                            key={ch.uid}
                            draft={ch}
                            index={idx}
                            isSaving={isSaving}
                            onUpdate={updateChannelDraft}
                            onTypeChange={handleChannelTypeChange}
                            onDelete={handleDeleteChannel}
                        />
                    ))}
                </div>
            ) : (
                <EmptyState
                    compact
                    title="Список каналов пуст. Нажмите «+ Добавить канал», чтобы сконфигурировать каналы источника."
                />
            )}

            <div className={styles.editorActions}>
                <Button
                    variant="secondary"
                    disabled={isSaving}
                    onClick={onCancel}
                >
                    Отмена
                </Button>
                <Button
                    type="submit"
                    variant="primary"
                    disabled={isSaving}
                >
                    {isSaving ? 'Сохранение…' : 'Сохранить конфигурацию'}
                </Button>
            </div>
        </form>
    );
}
