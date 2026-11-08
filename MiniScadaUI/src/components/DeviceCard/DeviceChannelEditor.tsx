import type { FormEvent } from 'react';
import { useDeviceChannelDrafts } from '../../hooks/useDeviceChannelDrafts';
import type { IDeviceConfig } from '../../types';
import { AlertBanner, Button, EmptyState } from '../ui';
import ChannelDraftRow from './ChannelDraftRow';
import styles from './DeviceChannelEditor.module.css';

export interface IDeviceChannelEditorProps {
    /** Исходная конфигурация устройства */
    readonly device: IDeviceConfig;
    /** Колбэк сохранения обновленной конфигурации устройства через REST API */
    readonly onSave: (updatedDevice: IDeviceConfig) => Promise<void> | void;
    /** Колбэк отмены режима редактирования */
    readonly onCancel: () => void;
}

/**
 * Форма полной конфигурации каналов внутри карточки устройства (`DeviceCard`).
 */
export function DeviceChannelEditor({
    device,
    onSave,
    onCancel,
}: IDeviceChannelEditorProps) {
    const {
        drafts,
        isSaving,
        errorMessage,
        setErrorMessage,
        updateChannelDraft,
        handleChannelTypeChange,
        handleAddChannel,
        handleDeleteChannel,
        handleSave,
    } = useDeviceChannelDrafts({ device, onSave });

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        await handleSave();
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

export default DeviceChannelEditor;
