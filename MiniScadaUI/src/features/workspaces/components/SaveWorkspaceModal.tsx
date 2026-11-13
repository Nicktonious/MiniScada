import { useState, type FormEvent } from 'react';
import { useDashboardStore } from '../../../store/useDashboardStore';
import { useDeviceConfigStore } from '../../../store/useDeviceConfigStore';
import { useTwinConfigStore } from '../../../store/useTwinConfigStore';
import { useWorkspaceStore } from '../../../store/useWorkspaceStore';
import { AlertBanner, Button, FormField, Input, ModalDialog, SegmentedControl } from '../../../components/ui';
import styles from './SaveWorkspaceModal.module.css';

export interface SaveWorkspaceModalProps {
    readonly isOpen: boolean;
    readonly initialMode?: 'update' | 'create_new';
    readonly onClose: () => void;
}

interface SaveWorkspaceFormProps {
    readonly initialMode: 'update' | 'create_new';
    readonly onClose: () => void;
}

function SaveWorkspaceForm({ initialMode, onClose }: SaveWorkspaceFormProps) {
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);
    const saveWorkspace = useWorkspaceStore((state) => state.saveWorkspace);
    const isSaving = useWorkspaceStore((state) => state.isLoading);
    const storeError = useWorkspaceStore((state) => state.error);

    const devices = useDeviceConfigStore((state) => state.devices);
    const twins = useTwinConfigStore((state) => state.twins);
    const charts = useDashboardStore((state) => state.charts);

    const hasActiveWorkspace = Boolean(activeWorkspace);
    const [mode, setMode] = useState<'update' | 'create_new'>(
        hasActiveWorkspace ? initialMode : 'create_new',
    );
    const [name, setName] = useState(
        activeWorkspace
            ? initialMode === 'create_new'
                ? `${activeWorkspace.name} (копия)`
                : activeWorkspace.name
            : '',
    );
    const [description, setDescription] = useState(activeWorkspace?.description || '');
    const [validationError, setValidationError] = useState<string | null>(null);

    const errorMessage = validationError || storeError;

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName) {
            setValidationError('Укажите наименование рабочего пространства.');
            return;
        }

        setValidationError(null);

        try {
            await saveWorkspace({
                name: trimmedName,
                description: description.trim(),
                asNew: mode === 'create_new',
            });
            onClose();
        } catch {
            // Ошибка уже зафиксирована в Zustand сторе
        }
    };

    return (
        <form
            className={styles.form}
            onSubmit={handleSubmit}
        >
            {hasActiveWorkspace && activeWorkspace && (
                <SegmentedControl<'update' | 'create_new'>
                    value={mode}
                    onChange={(newMode) => {
                        setMode(newMode);
                        if (newMode === 'update') {
                            setName(activeWorkspace.name);
                        } else {
                            setName(`${activeWorkspace.name} (копия)`);
                        }
                    }}
                    options={[
                        {
                            id: 'update',
                            label: `Обновить текущее («${activeWorkspace.name}»)`,
                        },
                        {
                            id: 'create_new',
                            label: 'Сохранить как новое…',
                        },
                    ]}
                />
            )}

            {errorMessage && (
                <AlertBanner
                    variant="error"
                    onDismiss={() => setValidationError(null)}
                >
                    {errorMessage}
                </AlertBanner>
            )}

            <FormField label="Наименование рабочего пространства *">
                <Input
                    type="text"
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
                {charts.length > 0 && (
                    <>
                        <span>·</span>
                        <strong>{charts.length} графиков мониторинга</strong>
                    </>
                )}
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
    );
}

export function SaveWorkspaceModal({
    isOpen,
    initialMode = 'update',
    onClose,
}: SaveWorkspaceModalProps) {
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);
    const hasActiveWorkspace = Boolean(activeWorkspace);

    const modalTitle =
        hasActiveWorkspace && initialMode === 'update'
            ? 'Сохранить изменения в рабочем пространстве'
            : 'Сохранить как новое рабочее пространство';

    return (
        <ModalDialog
            isOpen={isOpen}
            title={modalTitle}
            onClose={onClose}
        >
            {isOpen && (
                <SaveWorkspaceForm
                    key={activeWorkspace?.workspace_id ?? 'draft'}
                    initialMode={initialMode}
                    onClose={onClose}
                />
            )}
        </ModalDialog>
    );
}

export default SaveWorkspaceModal;
