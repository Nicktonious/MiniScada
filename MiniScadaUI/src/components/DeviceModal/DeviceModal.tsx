import { useEffect, useId, useRef, type MouseEvent } from 'react';
import { useDeviceById } from '../../store/useDeviceConfigStore';
import DeviceCard from '../DeviceCard/DeviceCard';
import { useDevicesView } from '../DeviceOverview/DevicesViewContext';
import styles from './DeviceModal.module.css';

/**
 * Большое модальное окно на базе нативного `<dialog closedby="any">` для работы
 * с карточкой конкретного Modbus-источника (`DeviceCard`).
 * Получает активное устройство из `useDevicesView()` + `useDeviceById()` без транзитного проброса пропсов.
 */
export default function DeviceModal() {
    const { activeModal, closeModal } = useDevicesView();
    const device = useDeviceById(activeModal?.deviceId);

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
            onClose={closeModal}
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
                    <DeviceCard device={device} />
                </div>
            </div>
        </dialog>
    );
}
