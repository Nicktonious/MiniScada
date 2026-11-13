import { useEffect, useMemo, useState } from 'react';
import { useWorkspaceStore } from '../../../store/useWorkspaceStore';
import type { IWorkspaceSummary } from '../../../types';
import { cn } from '../../../utils/cn';
import { AlertBanner, Button, EmptyState, ModalDialog, SearchInput, StatusBadge } from '../../../components/ui';
import styles from './OpenWorkspaceModal.module.css';

export interface OpenWorkspaceModalProps {
    readonly isOpen: boolean;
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

export function OpenWorkspaceModal({
    isOpen,
    onClose,
}: OpenWorkspaceModalProps) {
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
        if (isOpen) {
            setDismissedError(null);
            void fetchWorkspaces();
        }
    }, [isOpen, fetchWorkspaces]);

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
        <ModalDialog
            isOpen={isOpen}
            title="Рабочие пространства"
            onClose={onClose}
        >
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
        </ModalDialog>
    );
}

export default OpenWorkspaceModal;
