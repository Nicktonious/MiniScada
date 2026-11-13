import type { IDeviceConfig } from '../../../types';
import type { IDigitalTwin } from '../../../types/digitalTwin';
import { ModalDialog } from '../../../components/ui';
import TwinEditor from './TwinEditor';

export interface TwinModalProps {
    readonly twin: IDigitalTwin | null;
    readonly isCreateMode: boolean;
    readonly existingTwinIds: readonly string[];
    readonly devices: readonly IDeviceConfig[];
    readonly onClose: () => void;
    readonly onSaveTwin: (
        originalTwinId: string,
        updatedTwin: IDigitalTwin,
    ) => Promise<void> | void;
}

/**
 * Модальное окно создания и редактирования цифрового двойника на базе TwinEditor.
 */
export function TwinModal({
    twin,
    isCreateMode,
    existingTwinIds,
    devices,
    onClose,
    onSaveTwin,
}: TwinModalProps) {
    if (!twin) return null;

    const modalTitle = isCreateMode
        ? 'Создание цифрового двойника'
        : 'Редактирование цифрового двойника';

    return (
        <ModalDialog
            isOpen={true}
            title={modalTitle}
            onClose={onClose}
        >
            <TwinEditor
                initialTwin={twin}
                isCreateMode={isCreateMode}
                existingTwinIds={existingTwinIds}
                devices={devices}
                onSave={onSaveTwin}
                onCancel={onClose}
            />
        </ModalDialog>
    );
}

export default TwinModal;
