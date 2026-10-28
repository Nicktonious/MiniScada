import { useId, useState } from 'react';
import { useDeviceConfigStore, useDevices } from '../../store/useDeviceConfigStore';
import {
    parseUploadedDeviceConfigs,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import { useDevicesView } from '../DeviceOverview/DevicesViewContext';
import { AlertBanner, Button, JsonFileUploadButton } from '../ui';
import ConfigBatchList, { type IConfigFeedback } from './ConfigBatchList';
import styles from './DeviceConfigPanel.module.css';

/**
 * Панель управления конфигурациями устройств на вкладке «Устройства».
 */
export default function DeviceConfigPanel() {
    const devices = useDevices();
    const importConfigs = useDeviceConfigStore((state) => state.importConfigs);
    const { hideDisabled, setHideDisabled } = useDevicesView();

    const replaceModeId = useId();
    const hideDisabledId = useId();

    const [isExpanded, setIsExpanded] = useState(false);
    const [replaceOnImport, setReplaceOnImport] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [feedback, setFeedback] = useState<IConfigFeedback | null>(null);

    const handleFilesSelected = async (files: readonly File[]) => {
        setIsImporting(true);
        setFeedback(null);

        try {
            const aggregated: IDeviceConfigCompat[] = [];

            for (const file of files) {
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
        }
    };

    return (
        <section
            className={styles.panel}
            aria-label="Управление конфигурациями устройств"
        >
            <div className={styles.toolbar}>
                <div className={styles.toolbarLeft}>
                    <JsonFileUploadButton
                        variant="primary"
                        disabled={isImporting}
                        onBeforeOpen={() => setFeedback(null)}
                        onFilesSelected={handleFilesSelected}
                    >
                        Импорт / Открыть JSON…
                    </JsonFileUploadButton>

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

                    <Button
                        variant="secondary"
                        aria-expanded={isExpanded}
                        onClick={() => setIsExpanded((prev) => !prev)}
                    >
                        {isExpanded
                            ? 'Свернуть список конфигов'
                            : `Выбор и отключение конфигов (${devices.length})`}
                    </Button>
                </div>
            </div>

            {feedback && (
                <AlertBanner
                    variant={feedback.type}
                    onDismiss={() => setFeedback(null)}
                >
                    {feedback.message}
                </AlertBanner>
            )}

            {isExpanded && <ConfigBatchList onFeedback={setFeedback} />}
        </section>
    );
}
