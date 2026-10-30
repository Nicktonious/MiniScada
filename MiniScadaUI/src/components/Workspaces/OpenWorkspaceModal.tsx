import { useEffect, useMemo, useState } from 'react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { cn } from '../../utils/cn';
import { AlertBanner, Button, EmptyState, ModalDialog, StatusBadge } from '../ui';
import styles from './OpenWorkspaceModal.module.css';

export interface OpenWorkspaceModalProps {
    readonly isOpen: boolean;
    readonly onClose: () => void;
    readonly onOpenSaveCurrent: () => void;
}

export function OpenWorkspaceModal({
    isOpen,
    onClose,
    onOpenSaveCurrent,
}: OpenWorkspaceModalProps) {
    const workspaces = useWorkspaceStore((state) => state.workspaces);
    const activeWorkspace = useWorkspaceStore((state) => state.activeWorkspace);
    const fetchWorkspaces = useWorkspaceStore((state) => state.fetchWorkspaces);
    const activateWorkspace = useWorkspaceStore((state) => state.activateWorkspace);
    const deleteWorkspace = useWorkspaceStore((state) => state.deleteWorkspace);

    const [search, setSearch] = useState('');
    const [actionError, setActionError] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setActionError(null);
            void fetchWorkspaces();
        }
    }, [isOpen, fetchWorkspaces]);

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
        setIsProcessing(true);
        setActionError(null);
        try {
            await activateWorkspace(workspaceId);
            onClose();
        } catch (err) {
            setActionError(
                err instanceof Error ? err.message : 'Не удалось активировать рабочее пространство',
            );
        } finally {
            setIsProcessing(false);
        }
    };

    const handleDelete = async (workspaceId: string, name: string) => {
        if (!window.confirm(`Вы уверены, что хотите удалить рабочее пространство «${name}»?`)) {
            return;
        }

        setIsProcessing(true);
        setActionError(null);
        try {
            await deleteWorkspace(workspaceId);
        } catch (err) {
            setActionError(
                err instanceof Error ? err.message : 'Не удалось удалить рабочее пространство',
            );
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <ModalDialog
            isOpen={isOpen}
            title="Рабочие пространства"
            onClose={onClose}
        >
            <div className={styles.container}>
                {actionError && (
                    <AlertBanner
                        variant="error"
                        onDismiss={() => setActionError(null)}
                    >
                        {actionError}
                    </AlertBanner>
                )}

                {workspaces.length > 0 && (
                    <div className={styles.searchBar}>
                        <input
                            type="search"
                            className={styles.searchInput}
                            placeholder="Поиск по сохраненным пространствам…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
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
                        {filtered.map((ws) => {
                            const isCurrent = activeWorkspace?.workspace_id === ws.workspace_id;
                            const updatedText = ws.updated_at
                                ? new Date(ws.updated_at).toLocaleString('ru-RU')
                                : null;

                            return (
                                <article
                                    key={ws.workspace_id}
                                    className={cn(styles.card, isCurrent && styles.cardActive)}
                                >
                                    <div className={styles.cardHeader}>
                                        <div className={styles.cardTitleArea}>
                                            <h4 className={styles.cardTitle}>{ws.name}</h4>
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
                                                    disabled={isProcessing}
                                                    onClick={() => handleActivate(ws.workspace_id)}
                                                >
                                                    Активировать
                                                </Button>
                                            )}

                                            <Button
                                                variant="danger"
                                                size="sm"
                                                disabled={isProcessing}
                                                onClick={() => handleDelete(ws.workspace_id, ws.name)}
                                                title="Удалить рабочее пространство"
                                            >
                                                ✕
                                            </Button>
                                        </div>
                                    </div>

                                    {ws.description && (
                                        <p className={styles.description}>{ws.description}</p>
                                    )}

                                    <footer className={styles.cardFooter}>
                                        <span className={styles.metaText}>
                                            Устройств: <strong>{ws.device_count ?? 0}</strong> ·
                                            Двойников: <strong>{ws.twin_count ?? 0}</strong>
                                        </span>
                                        {updatedText && (
                                            <span className={styles.metaText}>
                                                Обновлено: {updatedText}
                                            </span>
                                        )}
                                    </footer>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>
        </ModalDialog>
    );
}

export default OpenWorkspaceModal;
