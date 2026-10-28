import { useId, useRef, useState, type ChangeEvent } from 'react';
import { useDeviceConfigStore, useDevices } from '../../store/useDeviceConfigStore';
import { cn } from '../../utils/cn';
import {
    parseUploadedDeviceConfigs,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import { useDevicesView } from '../DeviceOverview/DevicesViewContext';
import ConfigBatchList, { type IConfigFeedback } from './ConfigBatchList';
import styles from './DeviceConfigPanel.module.css';

/**
 * Панель управления конфигурациями устройств на вкладке «Устройства».
 * Берет список устройств и экшен импорта из `useDeviceConfigStore`,
 * а состояние фильтра `hideDisabled` — из `useDevicesView()`.
 */
export default function DeviceConfigPanel() {
    const devices = useDevices();
    const importConfigs = useDeviceConfigStore((state) => state.importConfigs);
    const { hideDisabled, setHideDisabled } = useDevicesView();

    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const replaceModeId = useId();
    const hideDisabledId = useId();

    const [isExpanded, setIsExpanded] = useState(false);
    const [replaceOnImport, setReplaceOnImport] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [feedback, setFeedback] = useState<IConfigFeedback | null>(null);

    const handleOpenFileClick = () => {
        setFeedback(null);
        fileInputRef.current?.click();
    };

    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const fileList = event.target.files;
        if (!fileList || fileList.length === 0) return;

        setIsImporting(true);
        setFeedback(null);

        try {
            const aggregated: IDeviceConfigCompat[] = [];

            for (const file of Array.from(fileList)) {
                const text = await file.text();
                let rawJson: unknown;
                try {
                    rawJson = JSON.parse(text);
                } catch {
                    throw new Error(`Файл «${file.name}» содержит синтаксическую ошибку JSON`);
                }

                const parsedFromFile = parseUploadedDeviceConfigs(rawJson);
                aggregated.push(...parsedFromFile);
            }

            await importConfigs(aggregated, replaceOnImport);

            setFeedback({
                type: 'success',
                message: `Загружено конфигураций устройств: ${aggregated.length} шт. (${
                    replaceOnImport ? 'список заменен' : 'добавлено/обновлено'
                })`,
            });
            setIsExpanded(true);
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : 'Не удалось прочитать файл конфигурации';
            setFeedback({ type: 'error', message: msg });
        } finally {
            setIsImporting(false);
            event.target.value = '';
        }
    };

    return (
        <section
            className={styles.panel}
            aria-label="Управление конфигурациями устройств"
        >
            <div className={styles.toolbar}>
                <div className={styles.toolbarLeft}>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json"
                        multiple
                        className={styles.hiddenFileInput}
                        onChange={handleFileChange}
                    />
                    <button
                        type="button"
                        className={styles.primaryBtn}
                        disabled={isImporting}
                        onClick={handleOpenFileClick}
                    >
                        Импорт / Открыть JSON…
                    </button>

                    <label
                        htmlFor={replaceModeId}
                        className={styles.checkboxLabel}
                    >
                        <input
                            id={replaceModeId}
                            type="checkbox"
                            checked={replaceOnImport}
                            onChange={(e) => setReplaceOnImport(e.target.checked)}
                            disabled={isImporting}
                        />
                        <span>Заменить текущий список при открытии</span>
                    </label>
                </div>

                <div className={styles.toolbarRight}>
                    <label
                        htmlFor={hideDisabledId}
                        className={styles.checkboxLabel}
                    >
                        <input
                            id={hideDisabledId}
                            type="checkbox"
                            checked={hideDisabled}
                            onChange={(e) => setHideDisabled(e.target.checked)}
                        />
                        <span>Скрывать выключенные устройства</span>
                    </label>

                    <button
                        type="button"
                        className={styles.secondaryBtn}
                        aria-expanded={isExpanded}
                        onClick={() => setIsExpanded((prev) => !prev)}
                    >
                        {isExpanded
                            ? 'Свернуть список конфигов'
                            : `Выбор и отключение конфигов (${devices.length})`}
                    </button>
                </div>
            </div>

            {feedback && (
                <div
                    className={cn(
                        styles.feedbackBanner,
                        feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                    )}
                    role={feedback.type === 'error' ? 'alert' : 'status'}
                >
                    <span>{feedback.message}</span>
                    <button
                        type="button"
                        className={styles.dismissBtn}
                        onClick={() => setFeedback(null)}
                        aria-label="Закрыть уведомление"
                    >
                        ✕
                    </button>
                </div>
            )}

            {isExpanded && <ConfigBatchList onFeedback={setFeedback} />}
        </section>
    );
}
