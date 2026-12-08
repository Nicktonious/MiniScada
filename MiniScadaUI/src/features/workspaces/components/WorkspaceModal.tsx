import { memo, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useDashboardStore } from '../../../store/useDashboardStore';
import { useDeviceConfigStore } from '../../../store/useDeviceConfigStore';
import { useTwinConfigStore } from '../../../store/useTwinConfigStore';
import { useWorkspaceStore } from '../../../store/useWorkspaceStore';
import type { IWorkspaceSummary } from '../../../types';
import { cn } from '../../../utils/cn';
import {
    AlertBanner,
    Button,
    EmptyState,
    FormField,
    Input,
    ModalDialog,
    ModalFooter,
    SearchInput,
    SegmentedControl,
    StatusBadge,
} from '../../../components/ui';
import styles from './WorkspaceModal.module.css';

export type WorkspaceModalMode = 'open' | 'save' | 'save_as';

export interface IWorkspaceModalProps {
    readonly isOpen: boolean;
    readonly mode: WorkspaceModalMode;
    readonly onClose: () => void;
}

interface WorkspaceListItemProps {
    readonly workspace: IWorkspaceSummary;
    readonly isCurrent: boolean;
    readonly isLoading: boolean;
    readonly onActivate: (workspaceId: string) => void;
    readonly onDelete: (workspaceId: string, name: string) => void;
}

function WorkspaceListItem({
    workspace,
    isCurrent,
    isLoading,
    onActivate,
    onDelete,
}: WorkspaceListItemProps) {
    const updatedText = workspace.updated_at
        ? new Date(workspace.updated_at).toLocaleString('ru-RU')
        : null;

    return (
        <article className={cn(styles.card, isCurrent && styles.cardActive)}>
            <div className={styles.cardHeader}>
                <div className={styles.cardTitleArea}>
                    <h4 className={styles.cardTitle}>{workspace.name}</h4>
                    {isCurrent && (
                        <StatusBadge
                            variant="online"
                            label="Активно"
                        />
                    )}
                </div>

                <div className={styles.actions}>
                    {isCurrent ? (
                        <Button
                            variant="ghost"
                            size="sm"
                            disabled
                        >
                            Текущее
                        </Button>
                    ) : (
                        <Button
                            variant="primary"
                            size="sm"
                            disabled={isLoading}
                            onClick={() => onActivate(workspace.workspace_id)}
                        >
                            Активировать
                        </Button>
                    )}

                    <Button
                        variant="danger"
                        size="sm"
                        disabled={isLoading}
                        onClick={() => onDelete(workspace.workspace_id, workspace.name)}
                        title="Удалить рабочее пространство"
                    >
                        ✕
                    </Button>
                </div>
            </div>

            {workspace.description && (
                <p className={styles.description}>{workspace.description}</p>
            )}

            <footer className={styles.cardFooter}>
                <span className={styles.metaText}>
                    Устройств: <strong>{workspace.device_count ?? 0}</strong> · Двойников:{' '}
                    <strong>{workspace.twin_count ?? 0}</strong>
                </span>
                {updatedText && (
                    <span className={styles.metaText}>Обновлено: {updatedText}</span>
                )}
            </footer>
        </article>
    );
}

function WorkspaceOpenView({ onClose }: { readonly onClose: () => void }) {
    const workspaces = useWorkspaceStore((state) => state.workspaces);
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);
    const isLoading = useWorkspaceStore((state) => state.isLoading);
    const storeError = useWorkspaceStore((state) => state.error);
    const fetchWorkspaces = useWorkspaceStore((state) => state.fetchWorkspaces);
    const activateWorkspace = useWorkspaceStore((state) => state.activateWorkspace);
    const deleteWorkspace = useWorkspaceStore((state) => state.deleteWorkspace);

    const [search, setSearch] = useState('');
    const [dismissedError, setDismissedError] = useState<string | null>(null);

    useEffect(() => {
        setDismissedError(null);
        void fetchWorkspaces();
    }, [fetchWorkspaces]);

    const activeError = storeError && storeError !== dismissedError ? storeError : null;

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return workspaces;
        return workspaces.filter(
            (w) =>
                w.name.toLowerCase().includes(q) ||
                (w.description && w.description.toLowerCase().includes(q)),
        );
    }, [workspaces, search]);

    const handleActivate = async (workspaceId: string) => {
        try {
            await activateWorkspace(workspaceId);
            onClose();
        } catch {
            // Ошибка фиксируется в store
        }
    };

    const handleDelete = async (workspaceId: string, name: string) => {
        if (!window.confirm(`Вы уверены, что хотите удалить рабочее пространство «${name}»?`)) {
            return;
        }
        try {
            await deleteWorkspace(workspaceId);
        } catch {
            // Ошибка фиксируется в store
        }
    };

    return (
        <div className={styles.container}>
            {activeError && (
                <AlertBanner
                    variant="error"
                    onDismiss={() => setDismissedError(activeError)}
                >
                    {activeError}
                </AlertBanner>
            )}

            {workspaces.length > 0 && (
                <div className={styles.searchBar}>
                    <SearchInput
                        placeholder="Поиск по сохраненным пространствам…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onClear={() => setSearch('')}
                        showSearchIcon
                    />
                </div>
            )}

            {filtered.length === 0 ? (
                <EmptyState
                    title="Рабочие пространства не найдены"
                    description={
                        workspaces.length === 0
                            ? 'В базе пока нет сохраненных рабочих пространств. Загрузите конфигурации и сохраните текущее пространство.'
                            : 'По вашему поисковому запросу ничего не найдено.'
                    }
                />
            ) : (
                <div className={styles.list}>
                    {filtered.map((ws) => (
                        <WorkspaceListItem
                            key={ws.workspace_id}
                            workspace={ws}
                            isCurrent={activeWorkspace?.workspace_id === ws.workspace_id}
                            isLoading={isLoading}
                            onActivate={handleActivate}
                            onDelete={handleDelete}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

function WorkspaceSaveView({
    initialMode,
    onClose,
}: {
    readonly initialMode: 'update' | 'create_new';
    readonly onClose: () => void;
}) {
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
            // Ошибка зафиксирована в Zustand сторе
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

            <ModalFooter
                onCancel={onClose}
                isSubmitting={isSaving}
                submitLabel={mode === 'update' ? 'Обновить пространство' : 'Сохранить пространство'}
            />
        </form>
    );
}

/**
 * Единый модальный диалог управления рабочими пространствами (просмотр/открытие и сохранение).
 */
export function WorkspaceModal({ isOpen, mode, onClose }: IWorkspaceModalProps) {
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);

    const title =
        mode === 'open'
            ? 'Рабочие пространства'
            : activeWorkspace && mode === 'save'
              ? 'Сохранить изменения в рабочем пространстве'
              : 'Сохранить как новое рабочее пространство';

    return (
        <ModalDialog
            isOpen={isOpen}
            title={title}
            onClose={onClose}
        >
            {isOpen && (
                mode === 'open' ? (
                    <WorkspaceOpenView onClose={onClose} />
                ) : (
                    <WorkspaceSaveView
                        key={activeWorkspace?.workspace_id ?? 'draft'}
                        initialMode={mode === 'save' ? 'update' : 'create_new'}
                        onClose={onClose}
                    />
                )
            )}
        </ModalDialog>
    );
}

export default memo(WorkspaceModal);
