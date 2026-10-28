import { useId, useRef, useState, type ChangeEvent } from 'react';
import { cn } from '../../utils/cn';
import {
    extractConnectionInfo,
    isDeviceConfigEnabled,
    parseUploadedDeviceConfigs,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import styles from './DeviceConfigPanel.module.css';

export interface IDeviceConfigPanelProps {
    /** Текущий список всех конфигураций устройств */
    readonly devices: readonly IDeviceConfigCompat[];
    /** Флаг скрытия выключенных карточек из основной сетки */
    readonly hideDisabledCards: boolean;
    /** Обработчик переключения видимости выключенных карточек */
    readonly onToggleHideDisabledCards: (hide: boolean) => void;
    /** Колбэк импорта (открытия) новых конфигураций из JSON-файлов */
    readonly onImportConfigs?: (
        configs: readonly IDeviceConfigCompat[],
        replace: boolean,
    ) => Promise<void> | void;
    /** Колбэк пакетного включения/выключения выбранных устройств */
    readonly onSetDevicesEnabled?: (
        deviceIds: readonly string[],
        enabled: boolean,
    ) => Promise<void> | void;
}

/**
 * Панель управления конфигурациями устройств на вкладке «Устройства».
 * Обеспечивает:
 * - открытие/импорт JSON-конфигураций с диска (в режиме добавления или замены списка);
 * - выбор конфигураций чекбоксами и групповое выключение/включение выбранных устройств;
 * - быстрое переключение активности отдельного конфига.
 */
export default function DeviceConfigPanel({
    devices,
    hideDisabledCards,
    onToggleHideDisabledCards,
    onImportConfigs,
    onSetDevicesEnabled,
}: IDeviceConfigPanelProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const replaceModeId = useId();
    const hideDisabledId = useId();

    const [isExpanded, setIsExpanded] = useState(false);
    const [replaceOnImport, setReplaceOnImport] = useState(false);
    const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
    const [isBusy, setIsBusy] = useState(false);
    const [feedback, setFeedback] = useState<{
        readonly type: 'success' | 'error';
        readonly message: string;
    } | null>(null);

    const validSelectedIds = devices.map((d) => d.device_id).filter((id) => selectedIds.has(id));
    const allSelected = devices.length > 0 && validSelectedIds.length === devices.length;

    const toggleSelectDevice = (deviceId: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(deviceId)) {
                next.delete(deviceId);
            } else {
                next.add(deviceId);
            }
            return next;
        });
    };

    const handleSelectAllChange = () => {
        if (allSelected) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(devices.map((d) => d.device_id)));
        }
    };

    const handleOpenFileClick = () => {
        setFeedback(null);
        fileInputRef.current?.click();
    };

    const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const fileList = event.target.files;
        if (!fileList || fileList.length === 0) return;

        setIsBusy(true);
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

            if (onImportConfigs) {
                await onImportConfigs(aggregated, replaceOnImport);
            }

            if (replaceOnImport) {
                setSelectedIds(new Set());
            }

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
            setIsBusy(false);
            event.target.value = '';
        }
    };

    const handleBatchToggle = async (enabled: boolean) => {
        if (validSelectedIds.length === 0 || !onSetDevicesEnabled) return;
        setIsBusy(true);
        setFeedback(null);
        try {
            await onSetDevicesEnabled(validSelectedIds, enabled);
            setFeedback({
                type: 'success',
                message: `${
                    enabled ? 'Включено' : 'Выключено'
                } выбранных конфигураций: ${validSelectedIds.length} шт.`,
            });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : 'Ошибка при изменении состояния конфигураций';
            setFeedback({ type: 'error', message: msg });
        } finally {
            setIsBusy(false);
        }
    };

    const handleSingleToggle = async (deviceId: string, nextEnabled: boolean) => {
        if (!onSetDevicesEnabled) return;
        setIsBusy(true);
        setFeedback(null);
        try {
            await onSetDevicesEnabled([deviceId], nextEnabled);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Ошибка при переключении конфигурации';
            setFeedback({ type: 'error', message: msg });
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <section
            className={styles.panel}
            aria-label="Управление конфигурациями устройств"
        >
            {/* Верхняя панель быстрых действий */}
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
                        disabled={isBusy}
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
                            disabled={isBusy}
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
                            checked={hideDisabledCards}
                            onChange={(e) => onToggleHideDisabledCards(e.target.checked)}
                        />
                        <span>Скрывать выключенные карточки</span>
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

            {/* Уведомление о результате импорта или ошибки */}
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

            {/* Раскрывающийся список конфигураций для пакетного включения/выключения */}
            {isExpanded && (
                <div className={styles.configListSection}>
                    <div className={styles.batchBar}>
                        <label className={styles.checkboxLabel}>
                            <input
                                type="checkbox"
                                checked={allSelected}
                                onChange={handleSelectAllChange}
                                disabled={devices.length === 0 || isBusy}
                            />
                            <span>
                                Выбрано: <strong>{validSelectedIds.length}</strong> из{' '}
                                {devices.length}
                            </span>
                        </label>

                        <div className={styles.batchActions}>
                            <button
                                type="button"
                                className={styles.dangerOutlineBtn}
                                disabled={validSelectedIds.length === 0 || isBusy}
                                onClick={() => handleBatchToggle(false)}
                            >
                                Выключить выбранные
                            </button>
                            <button
                                type="button"
                                className={styles.secondaryBtn}
                                disabled={validSelectedIds.length === 0 || isBusy}
                                onClick={() => handleBatchToggle(true)}
                            >
                                Включить выбранные
                            </button>
                        </div>
                    </div>

                    {devices.length > 0 ? (
                        <ul className={styles.configList}>
                            {devices.map((dev) => {
                                const isEnabled = isDeviceConfigEnabled(dev);
                                const isChecked = selectedIds.has(dev.device_id);
                                const conn = extractConnectionInfo(dev);
                                const chCount = Array.isArray(dev.channels)
                                    ? dev.channels.length
                                    : 0;

                                return (
                                    <li
                                        key={dev.device_id}
                                        className={cn(
                                            styles.configRow,
                                            !isEnabled && styles.configRowDisabled,
                                        )}
                                    >
                                        <label className={styles.rowMain}>
                                            <input
                                                type="checkbox"
                                                checked={isChecked}
                                                onChange={() => toggleSelectDevice(dev.device_id)}
                                                disabled={isBusy}
                                            />
                                            <div className={styles.rowInfo}>
                                                <span className={styles.rowName}>
                                                    {dev.name || dev.device_id}
                                                </span>
                                                <span className={styles.rowMeta}>
                                                    {dev.device_id} • {conn.protocol} (
                                                    {conn.endpoint}) • Slave #{conn.slaveId} •
                                                    Каналов: {chCount}
                                                </span>
                                            </div>
                                        </label>

                                        <div className={styles.rowRight}>
                                            <span
                                                className={cn(
                                                    styles.stateTag,
                                                    isEnabled
                                                        ? styles.stateActive
                                                        : styles.stateDisabled,
                                                )}
                                            >
                                                {isEnabled ? 'Активен' : 'Выключен'}
                                            </span>
                                            <button
                                                type="button"
                                                className={styles.rowToggleBtn}
                                                disabled={isBusy}
                                                onClick={() =>
                                                    handleSingleToggle(dev.device_id, !isEnabled)
                                                }
                                            >
                                                {isEnabled ? 'Выключить' : 'Включить'}
                                            </button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <div className={styles.emptyListHint}>
                            Список конфигураций пуст. Импортируйте JSON-файл устройства.
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
