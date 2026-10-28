import { useState } from 'react';
import { parseDigitalTwinsJsonPayload, type IDigitalTwin } from '../../types/digitalTwin';
import { AlertBanner, Button, JsonFileUploadButton } from '../ui';
import styles from './TwinConfigPanel.module.css';

export interface TwinConfigPanelProps {
    readonly twinsCount: number;
    readonly onImportTwins: (
        imported: readonly IDigitalTwin[],
        replace: boolean,
    ) => Promise<void> | void;
    readonly onExportAllTwins: () => void;
    readonly onCreateNewTwin: () => void;
}

export default function TwinConfigPanel({
    twinsCount,
    onImportTwins,
    onExportAllTwins,
    onCreateNewTwin,
}: TwinConfigPanelProps) {
    const [isExpanded, setIsExpanded] = useState(false);
    const [replaceExisting, setReplaceExisting] = useState(false);
    const [statusMessage, setStatusMessage] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    const handleFilesSelected = async (files: readonly File[]) => {
        const loadedTwins: IDigitalTwin[] = [];
        const errors: string[] = [];

        for (const file of files) {
            try {
                const text = await file.text();
                const rawJson = JSON.parse(text);
                const parsed = parseDigitalTwinsJsonPayload(rawJson);
                if (parsed.length === 0) {
                    errors.push(`${file.name}: не найдено валидных объектов цифровых двойников`);
                } else {
                    loadedTwins.push(...parsed);
                }
            } catch (err) {
                errors.push(
                    `${file.name}: ${err instanceof Error ? err.message : 'ошибка разбора JSON'}`,
                );
            }
        }

        if (loadedTwins.length > 0) {
            try {
                await onImportTwins(loadedTwins, replaceExisting);
                setStatusMessage({
                    type: 'success',
                    text: `Успешно импортировано цифровых двойников: ${loadedTwins.length} шт.${
                        errors.length > 0 ? ` (пропущено с ошибками: ${errors.length})` : ''
                    }`,
                });
            } catch (err) {
                setStatusMessage({
                    type: 'error',
                    text:
                        err instanceof Error
                            ? err.message
                            : 'Ошибка при импорте цифровых двойников',
                });
            }
        } else if (errors.length > 0) {
            setStatusMessage({
                type: 'error',
                text: errors.join('; '),
            });
        }
    };

    return (
        <section
            className={styles.panel}
            aria-label="Управление конфигурациями цифровых двойников"
        >
            <div className={styles.panelBar}>
                <div className={styles.panelTitleGroup}>
                    <button
                        type="button"
                        className={styles.expandToggle}
                        onClick={() => setIsExpanded((prev) => !prev)}
                        aria-expanded={isExpanded}
                    >
                        <span className={styles.chevron}>{isExpanded ? '▾' : '▸'}</span>
                        <span className={styles.panelTitle}>
                            Импорт и хранение конфигураций двойников
                        </span>
                    </button>
                    <span className={styles.counterBadge}>Всего: {twinsCount}</span>
                </div>

                <div className={styles.quickActions}>
                    <Button
                        variant="primary"
                        onClick={onCreateNewTwin}
                    >
                        + Создать двойник
                    </Button>

                    <JsonFileUploadButton
                        variant="ghost"
                        title="Импортировать JSON-файлы цифровых двойников"
                        onBeforeOpen={() => setStatusMessage(null)}
                        onFilesSelected={handleFilesSelected}
                    >
                        Импорт / Открыть JSON
                    </JsonFileUploadButton>

                    <Button
                        variant="secondary"
                        onClick={onExportAllTwins}
                        disabled={twinsCount === 0}
                        title="Скачать текущие конфигурации всех двойников в JSON-файл"
                    >
                        Скачать JSON
                    </Button>
                </div>
            </div>

            {statusMessage && (
                <AlertBanner
                    variant={statusMessage.type}
                    onDismiss={() => setStatusMessage(null)}
                >
                    {statusMessage.text}
                </AlertBanner>
            )}

            {isExpanded && (
                <div className={styles.drawerBody}>
                    <div className={styles.drawerControls}>
                        <label className={styles.checkboxLabel}>
                            <input
                                type="checkbox"
                                checked={replaceExisting}
                                onChange={(e) => setReplaceExisting(e.target.checked)}
                            />
                            <span>Заменять существующий реестр двойников при импорте JSON</span>
                        </label>
                        <span className={styles.formatHint}>
                            Поддерживаются как массив <code>channels: [...]</code> с метаданными,
                            так и формат <code>telemetry: &#123; ... &#125;</code>
                        </span>
                    </div>
                </div>
            )}
        </section>
    );
}
