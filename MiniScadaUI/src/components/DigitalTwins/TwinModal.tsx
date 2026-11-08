import { useState } from 'react';
import type { IDeviceConfig } from '../../types';
import type { IDigitalTwin } from '../../types/digitalTwin';
import { ModalDialog } from '../ui';
import TwinDetails from './TwinDetails';
import TwinEditor from './TwinEditor';

export interface TwinModalProps {
    readonly twin: IDigitalTwin | null;
    readonly initialMode: 'view' | 'edit' | 'create';
    readonly existingTwinIds: readonly string[];
    readonly devices: readonly IDeviceConfig[];
    readonly onClose: () => void;
    readonly onSaveTwin: (
        originalTwinId: string,
        updatedTwin: IDigitalTwin,
    ) => Promise<void> | void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
}

interface TwinModalContentProps {
    readonly twin: IDigitalTwin;
    readonly initialMode: 'view' | 'edit' | 'create';
    readonly existingTwinIds: readonly string[];
    readonly devices: readonly IDeviceConfig[];
    readonly onClose: () => void;
    readonly onSaveTwin: (
        originalTwinId: string,
        updatedTwin: IDigitalTwin,
    ) => Promise<void> | void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
}

function TwinModalContent({
    twin,
    initialMode,
    existingTwinIds,
    devices,
    onClose,
    onSaveTwin,
    onExportTwin,
}: TwinModalContentProps) {
    const [mode, setMode] = useState<'view' | 'edit' | 'create'>(initialMode);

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
              ? 'Редактирование цифрового двойника'
              : 'Карточка цифрового двойника';

    return (
        <ModalDialog
            isOpen={true}
            title={modalTitle}
            onClose={onClose}
        >
            {mode === 'view' ? (
                <TwinDetails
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
        </ModalDialog>
    );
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
    if (!twin) return null;

    return (
        <TwinModalContent
            key={`${twin.twin_id}:${initialMode}`}
            twin={twin}
            initialMode={initialMode}
            existingTwinIds={existingTwinIds}
            devices={devices}
            onClose={onClose}
            onSaveTwin={onSaveTwin}
            onExportTwin={onExportTwin}
        />
    );
}
