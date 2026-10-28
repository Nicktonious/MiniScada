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

const CHANNEL_TYPES: readonly {
    readonly value: ChannelType;
    readonly label: string;
}[] = [
    { value: 'DI', label: 'DI (Дискретный вход)' },
    { value: 'DO', label: 'DO (Дискретный выход)' },
    { value: 'AI', label: 'AI (Аналоговый вход)' },
];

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
    const [newChannelType, setNewChannelType] = useState<ChannelType>('AI');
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
        setDrafts((prev) => [...prev, createEmptyChannelDraft(prev, newChannelType)]);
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

                <div className={styles.addChannelBar}>
                    <select
                        className={styles.editorSelectCompact}
                        value={newChannelType}
                        disabled={isSaving}
                        aria-label="Тип добавляемого канала"
                        onChange={(e) => setNewChannelType(e.target.value as ChannelType)}
                    >
                        {CHANNEL_TYPES.map((opt) => (
                            <option
                                key={opt.value}
                                value={opt.value}
                            >
                                {opt.label}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        className={styles.addChannelBtn}
                        disabled={isSaving}
                        onClick={handleAddChannel}
                    >
                        + Добавить канал
                    </button>
                </div>
            </div>

            {errorMessage && (
                <div
                    className={styles.editorError}
                    role="alert"
                >
                    {errorMessage}
                </div>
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
                <div className={styles.emptyHint}>
                    Список каналов пуст. Нажмите «+ Добавить канал», чтобы сконфигурировать каналы
                    источника.
                </div>
            )}

            <div className={styles.editorActions}>
                <button
                    type="button"
                    className={styles.editorCancelBtn}
                    disabled={isSaving}
                    onClick={onCancel}
                >
                    Отмена
                </button>
                <button
                    type="submit"
                    className={styles.editorSaveBtn}
                    disabled={isSaving}
                >
                    {isSaving ? 'Сохранение…' : 'Сохранить конфигурацию'}
                </button>
            </div>
        </form>
    );
}
