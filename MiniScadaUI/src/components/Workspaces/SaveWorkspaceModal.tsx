import { useEffect, useState, type FormEvent } from 'react';
import { useDeviceConfigStore } from '../../store/useDeviceConfigStore';
import { useTwinConfigStore } from '../../store/useTwinConfigStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { cn } from '../../utils/cn';
import { AlertBanner, Button, FormField, ModalDialog } from '../ui';
import styles from './SaveWorkspaceModal.module.css';

export interface SaveWorkspaceModalProps {
    readonly isOpen: boolean;
    readonly initialMode?: 'update' | 'create_new';
    readonly onClose: () => void;
}

export function SaveWorkspaceModal({
    isOpen,
    initialMode = 'update',
    onClose,
}: SaveWorkspaceModalProps) {
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);
    const saveWorkspace = useWorkspaceStore((state) => state.saveWorkspace);

    const devices = useDeviceConfigStore((state) => state.devices);
    const twins = useTwinConfigStore((state) => state.twins);

    const hasActiveWorkspace = Boolean(activeWorkspace);
    const [mode, setMode] = useState<'update' | 'create_new'>(
        hasActiveWorkspace ? initialMode : 'create_new',
    );
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            setErrorMessage(null);
            if (activeWorkspace) {
                setMode(initialMode);
                setName(initialMode === 'create_new' ? `${activeWorkspace.name} (копия)` : activeWorkspace.name);
                setDescription(activeWorkspace.description || '');
            } else {
                setMode('create_new');
                setName('');
                setDescription('');
            }
        }
    }, [isOpen, activeWorkspace, initialMode]);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName) {
            setErrorMessage('Укажите наименование рабочего пространства.');
            return;
        }

        setIsSaving(true);
        setErrorMessage(null);

        try {
            await saveWorkspace({
                name: trimmedName,
                description: description.trim(),
                asNew: mode === 'create_new',
            });
            onClose();
        } catch (err) {
            setErrorMessage(
                err instanceof Error ? err.message : 'Не удалось сохранить рабочее пространство',
            );
        } finally {
            setIsSaving(false);
        }
    };

    const modalTitle =
        hasActiveWorkspace && mode === 'update'
            ? 'Сохранить изменения в рабочем пространстве'
            : 'Сохранить как новое рабочее пространство';

    return (
        <ModalDialog
            isOpen={isOpen}
            title={modalTitle}
            onClose={onClose}
        >
            <form
                className={styles.form}
                onSubmit={handleSubmit}
            >
                {hasActiveWorkspace && (
                    <div className={styles.modeSwitch}>
                        <button
                            type="button"
                            className={cn(styles.modeBtn, mode === 'update' && styles.modeBtnActive)}
                            onClick={() => {
                                setMode('update');
                                setName(activeWorkspace.name);
                            }}
                        >
                            Обновить текущее («{activeWorkspace.name}»)
                        </button>
                        <button
                            type="button"
                            className={cn(styles.modeBtn, mode === 'create_new' && styles.modeBtnActive)}
                            onClick={() => {
                                setMode('create_new');
                                setName(`${activeWorkspace.name} (копия)`);
                            }}
                        >
                            Сохранить как новое…
                        </button>
                    </div>
                )}

                {errorMessage && (
                    <AlertBanner
                        variant="error"
                        onDismiss={() => setErrorMessage(null)}
                    >
                        {errorMessage}
                    </AlertBanner>
                )}

                <FormField label="Наименование рабочего пространства *">
                    <input
                        type="text"
                        className={styles.input}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Например: Стенд водоподготовки Цех №1"
                        required
                        disabled={isSaving}
                    />
                </FormField>

                <FormField label="Описание (опционально)">
                    <textarea
                        className={styles.textarea}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Краткое описание технологической установки или стенда"
                        disabled={isSaving}
                    />
                </FormField>

                <div className={styles.statsBar}>
                    <span>Сохраняемый срез конфигураций:</span>
                    <strong>{devices.length} устройств</strong>
                    <span>·</span>
                    <strong>{twins.length} цифровых двойников</strong>
                </div>

                <div className={styles.actions}>
                    <Button
                        variant="secondary"
                        disabled={isSaving}
                        onClick={onClose}
                    >
                        Отмена
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        disabled={isSaving}
                    >
                        {isSaving
                            ? 'Сохранение…'
                            : mode === 'update'
                              ? 'Обновить пространство'
                              : 'Сохранить пространство'}
                    </Button>
                </div>
            </form>
        </ModalDialog>
    );
}

export default SaveWorkspaceModal;
