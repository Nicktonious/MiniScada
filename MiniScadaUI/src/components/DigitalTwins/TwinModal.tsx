import { useEffect, useState } from 'react';
import type { IDigitalTwin } from '../../types/digitalTwin';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import { ModalDialog } from '../ui';
import TwinCard from './TwinCard';
import TwinEditor from './TwinEditor';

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
    const [mode, setMode] = useState<'view' | 'edit' | 'create'>(initialMode);

    useEffect(() => {
        setMode(initialMode);
    }, [initialMode, twin?.twin_id]);

    const handleSave = async (originalTwinId: string, updatedTwin: IDigitalTwin) => {
        await onSaveTwin(originalTwinId, updatedTwin);
        if (mode === 'create') {
            onClose();
        } else {
            setMode('view');
        }
    };

    const modalTitle =
        mode === 'create'
            ? 'Создание цифрового двойника'
            : mode === 'edit'
              ? `Редактирование цифрового двойника • ${twin?.twin_id ?? ''}`
              : `Карточка цифрового двойника • ${twin?.twin_id ?? ''}`;

    return (
        <ModalDialog
            isOpen={Boolean(twin)}
            title={modalTitle}
            onClose={onClose}
        >
            {twin &&
                (mode === 'view' ? (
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
                ))}
        </ModalDialog>
    );
}
