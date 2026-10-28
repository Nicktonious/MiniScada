import { useEffect, useRef, useState } from 'react';
import type { IDigitalTwin } from '../../types/digitalTwin';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import TwinCard from './TwinCard';
import TwinEditor from './TwinEditor';
import styles from './TwinModal.module.css';

export interface TwinModalProps {
    readonly twin: IDigitalTwin | null;
    readonly initialMode: 'view' | 'edit' | 'create';
    readonly existingTwinIds: readonly string[];
    readonly devices: readonly IDeviceConfigCompat[];
    readonly onClose: () => void;
    readonly onSaveTwin: (
        originalTwinId: string,
        updatedTwin: IDigitalTwin,
    ) => Promise<void> | void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
}

export default function TwinModal({
    twin,
    initialMode,
    existingTwinIds,
    devices,
    onClose,
    onSaveTwin,
    onExportTwin,
}: TwinModalProps) {
    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const [mode, setMode] = useState<'view' | 'edit' | 'create'>(initialMode);

    useEffect(() => {
        setMode(initialMode);
    }, [initialMode, twin?.twin_id]);

    useEffect(() => {
        const dialogEl = dialogRef.current;
        if (!dialogEl) return;

        if (twin) {
            if (!dialogEl.open) {
                dialogEl.showModal();
            }
        } else if (dialogEl.open) {
            dialogEl.close();
        }
    }, [twin]);

    if (!twin) {
        return null;
    }

    const handleSave = async (originalTwinId: string, updatedTwin: IDigitalTwin) => {
        await onSaveTwin(originalTwinId, updatedTwin);
        if (mode === 'create') {
            onClose();
        } else {
            setMode('view');
        }
    };

    return (
        <dialog
            ref={dialogRef}
            className={styles.modalDialog}
            // @ts-expect-error -- HTML5 closedby="any" поддерживается современными браузерами
            closedby="any"
            onClose={onClose}
            onClick={(e) => {
                if (e.target === dialogRef.current) {
                    onClose();
                }
            }}
        >
            <div className={styles.modalShell}>
                <header className={styles.modalHeader}>
                    <div className={styles.modalHeaderTitles}>
                        <span className={styles.modalModeBadge}>
                            {mode === 'create'
                                ? 'Создание цифрового двойника'
                                : mode === 'edit'
                                  ? 'Редактирование цифрового двойника'
                                  : 'Карточка цифрового двойника'}
                        </span>
                    </div>

                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={onClose}
                        aria-label="Закрыть окно"
                    >
                        ✕
                    </button>
                </header>

                <div className={styles.modalContent}>
                    {mode === 'view' ? (
                        <TwinCard
                            twin={twin}
                            devices={devices}
                            onSwitchToEdit={() => setMode('edit')}
                            onExportTwin={onExportTwin}
                        />
                    ) : (
                        <TwinEditor
                            initialTwin={twin}
                            isCreateMode={mode === 'create'}
                            existingTwinIds={existingTwinIds}
                            devices={devices}
                            onSave={handleSave}
                            onCancel={() => {
                                if (mode === 'create') {
                                    onClose();
                                } else {
                                    setMode('view');
                                }
                            }}
                        />
                    )}
                </div>
            </div>
        </dialog>
    );
}
