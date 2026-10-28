import { useRef, useState } from 'react';
import { parseDigitalTwinsJsonPayload, type IDigitalTwin } from '../../types/digitalTwin';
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
        type: 'ok' | 'error';
        text: string;
    } | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleOpenFileDialog = () => {
        setStatusMessage(null);
        fileInputRef.current?.click();
    };

    const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const fileList = e.target.files;
        if (!fileList || fileList.length === 0) return;

        const loadedTwins: IDigitalTwin[] = [];
        const errors: string[] = [];

        for (const file of Array.from(fileList)) {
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

        e.target.value = '';

        if (loadedTwins.length > 0) {
            try {
                await onImportTwins(loadedTwins, replaceExisting);
                setStatusMessage({
                    type: 'ok',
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
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json"
                        multiple
                        className={styles.hiddenFileInput}
                        onChange={handleFilesSelected}
                    />
                    <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={onCreateNewTwin}
                    >
                        + Создать двойник
                    </button>
                    <button
                        type="button"
                        className={styles.btnImport}
                        onClick={handleOpenFileDialog}
                        title="Импортировать JSON-файлы цифровых двойников"
                    >
                        Импорт / Открыть JSON
                    </button>
                    <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={onExportAllTwins}
                        disabled={twinsCount === 0}
                        title="Скачать текущие конфигурации всех двойников в JSON-файл"
                    >
                        Скачать JSON
                    </button>
                </div>
            </div>

            {statusMessage && (
                <div
                    className={`${styles.statusBanner} ${
                        statusMessage.type === 'error' ? styles.statusError : styles.statusOk
                    }`}
                    role="status"
                >
                    <span>{statusMessage.text}</span>
                    <button
                        type="button"
                        className={styles.dismissBtn}
                        onClick={() => setStatusMessage(null)}
                        aria-label="Закрыть уведомление"
                    >
                        ✕
                    </button>
                </div>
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
