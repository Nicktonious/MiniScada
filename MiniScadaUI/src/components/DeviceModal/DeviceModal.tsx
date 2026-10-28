import { useEffect, useId, useRef, type MouseEvent } from 'react';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import DeviceCard from '../DeviceCard/DeviceCard';
import styles from './DeviceModal.module.css';

export interface IDeviceModalProps {
    /** Открытое в модалке устройство (null, если модалка закрыта) */
    readonly device: IDeviceConfigCompat | null;
    /** Начальный режим отображения карточки: просмотр ('details') или редактирование ('edit') */
    readonly initialMode?: 'details' | 'edit';
    /** Закрытие модального окна */
    readonly onClose: () => void;
    /** Обработчик переключения дискретного выхода (DO) */
    readonly onChannelToggle?: (channelId: string, nextValue: boolean) => void;
    /** Обработчик включения/выключения опроса устройства */
    readonly onToggleDeviceEnabled?: (deviceId: string, enabled: boolean) => void;
    /** Обработчик сохранения отредактированной конфигурации устройства через REST API */
    readonly onSaveDeviceConfig?: (
        deviceId: string,
        updatedDevice: IDeviceConfigCompat,
    ) => Promise<void> | void;
}

/**
 * Большое модальное окно на базе нативного `<dialog closedby="any">` для работы
 * с карточкой конкретного Modbus-источника (`DeviceCard`) и десятками его каналов.
 */
export default function DeviceModal({
    device,
    initialMode = 'details',
    onClose,
    onChannelToggle,
    onToggleDeviceEnabled,
    onSaveDeviceConfig,
}: IDeviceModalProps) {
    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (device) {
            if (!dialog.open) {
                dialog.showModal();
            }
        } else if (dialog.open) {
            dialog.close();
        }
    }, [device]);

    const handleDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        // Fallback для браузеров без нативной поддержки атрибута closedby="any"
        if (!('closedBy' in HTMLDialogElement.prototype)) {
            if (event.target !== dialog) return;
            const rect = dialog.getBoundingClientRect();
            const isDialogContent =
                rect.top <= event.clientY &&
                event.clientY <= rect.top + rect.height &&
                rect.left <= event.clientX &&
                event.clientX <= rect.left + rect.width;

            if (!isDialogContent) {
                dialog.close();
            }
        }
    };

    if (!device) {
        return null;
    }

    return (
        <dialog
            ref={dialogRef}
            // @ts-expect-error -- HTML атрибут closedby из современного стандарта HTML Dialog
            closedby="any"
            aria-labelledby={titleId}
            className={styles.dialog}
            onClose={onClose}
            onClick={handleDialogClick}
        >
            <div className={styles.modalShell}>
                <div className={styles.modalTopBar}>
                    <span
                        id={titleId}
                        className={styles.modalSubtitle}
                    >
                        Карточка источника Modbus • {device.device_id}
                    </span>
                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={() => dialogRef.current?.close()}
                        aria-label="Закрыть модальное окно"
                    >
                        ✕ Закрыть
                    </button>
                </div>

                <div className={styles.modalBody}>
                    <DeviceCard
                        key={`${device.device_id}-${initialMode}`}
                        device={device}
                        initialEditing={initialMode === 'edit'}
                        onChannelToggle={onChannelToggle}
                        onToggleDeviceEnabled={onToggleDeviceEnabled}
                        onSaveDeviceConfig={onSaveDeviceConfig}
                    />
                </div>
            </div>
        </dialog>
    );
}
