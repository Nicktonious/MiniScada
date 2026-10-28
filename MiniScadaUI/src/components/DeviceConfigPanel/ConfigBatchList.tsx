import { memo, useMemo, useState } from 'react';
import { useBatchSelection } from '../../hooks/useBatchSelection';
import { useDeviceConfigStore, useDevices } from '../../store/useDeviceConfigStore';
import { cn } from '../../utils/cn';
import { isDeviceConfigEnabled } from '../../utils/deviceAdapter';
import { Button, EmptyState, StatusBadge } from '../ui';
import styles from './DeviceConfigPanel.module.css';

export interface IConfigFeedback {
    readonly type: 'success' | 'error';
    readonly message: string;
}

export interface IConfigBatchListProps {
    /** Колбэк вывода уведомления об успехе или ошибке пакетной операции */
    readonly onFeedback: (feedback: IConfigFeedback | null) => void;
}

/**
 * Раскрывающийся список конфигураций устройств для пакетного включения/выключения опроса.
 */
function ConfigBatchList({ onFeedback }: IConfigBatchListProps) {
    const devices = useDevices();
    const setDevicesEnabled = useDeviceConfigStore((state) => state.setDevicesEnabled);
    const [isUpdating, setIsUpdating] = useState(false);

    const availableIds = useMemo(() => devices.map((d) => d.device_id), [devices]);
    const {
        selectedIds,
        validSelectedIds,
        allSelected,
        toggleSelect,
        toggleSelectAll,
    } = useBatchSelection(availableIds);

    const handleBatchToggle = async (enabled: boolean) => {
        if (validSelectedIds.length === 0) return;
        setIsUpdating(true);
        onFeedback(null);
        try {
            await setDevicesEnabled(validSelectedIds, enabled);
            onFeedback({
                type: 'success',
                message: `${
                    enabled ? 'Включено' : 'Выключено'
                } выбранных конфигураций: ${validSelectedIds.length} шт.`,
            });
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : 'Ошибка при изменении состояния конфигураций';
            onFeedback({ type: 'error', message: msg });
        } finally {
            setIsUpdating(false);
        }
    };

    const handleSingleToggle = async (deviceId: string, nextEnabled: boolean) => {
        setIsUpdating(true);
        onFeedback(null);
        try {
            await setDevicesEnabled([deviceId], nextEnabled);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Ошибка при переключении конфигурации';
            onFeedback({ type: 'error', message: msg });
        } finally {
            setIsUpdating(false);
        }
    };

    return (
        <div className={styles.configListSection}>
            <div className={styles.batchBar}>
                <label className={styles.checkboxLabel}>
                    <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        disabled={devices.length === 0 || isUpdating}
                    />
                    <span>
                        Выбрано: <strong>{validSelectedIds.length}</strong> из {devices.length}
                    </span>
                </label>

                <div className={styles.batchActions}>
                    <Button
                        variant="danger"
                        size="sm"
                        disabled={validSelectedIds.length === 0 || isUpdating}
                        onClick={() => void handleBatchToggle(false)}
                    >
                        Выключить выбранные
                    </Button>
                    <Button
                        variant="secondary"
                        size="sm"
                        disabled={validSelectedIds.length === 0 || isUpdating}
                        onClick={() => void handleBatchToggle(true)}
                    >
                        Включить выбранные
                    </Button>
                </div>
            </div>

            {devices.length > 0 ? (
                <ul className={styles.configList}>
                    {devices.map((dev) => {
                        const isEnabled = isDeviceConfigEnabled(dev);
                        const isChecked = selectedIds.has(dev.device_id);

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
                                        onChange={() => toggleSelect(dev.device_id)}
                                        disabled={isUpdating}
                                    />
                                    <div className={styles.rowInfo}>
                                        <span className={styles.rowName}>
                                            {dev.name || dev.device_id}
                                        </span>
                                        <span className={styles.rowMeta}>{dev.device_id}</span>
                                    </div>
                                </label>

                                <div className={styles.rowRight}>
                                    <StatusBadge
                                        variant={isEnabled ? 'online' : 'disabled'}
                                        label={isEnabled ? 'Активен' : 'Выключен'}
                                        showDot={false}
                                    />
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        disabled={isUpdating}
                                        onClick={() =>
                                            void handleSingleToggle(dev.device_id, !isEnabled)
                                        }
                                    >
                                        {isEnabled ? 'Выключить' : 'Включить'}
                                    </Button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <EmptyState
                    compact
                    title="Список конфигураций пуст. Импортируйте JSON-файл устройства."
                />
            )}
        </div>
    );
}

export default memo(ConfigBatchList);
