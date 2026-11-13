import { useDeviceById } from '../../../store/useDeviceConfigStore';
import DeviceCard from './DeviceCard';
import { ModalDialog } from '../../../components/ui';

export type DeviceModalMode = 'details' | 'edit';

export interface IDeviceModalProps {
    readonly deviceId: string | null;
    readonly mode: DeviceModalMode;
    readonly onClose: () => void;
    readonly onToggleMode: (editing: boolean) => void;
}

/**
 * Модальное окно карточки конкретного Modbus-источника (`DeviceCard`) на базе `ModalDialog`.
 */
export default function DeviceModal({
    deviceId,
    mode,
    onClose,
    onToggleMode,
}: IDeviceModalProps) {
    const device = useDeviceById(deviceId);

    const isEditing = mode === 'edit';
    const modalTitle = isEditing
        ? 'Редактирование каналов источника Modbus'
        : 'Карточка источника Modbus';

    return (
        <ModalDialog
            isOpen={Boolean(device)}
            title={modalTitle}
            onClose={onClose}
        >
            {device && (
                <DeviceCard
                    device={device}
                    isEditing={isEditing}
                    onToggleEditing={onToggleMode}
                />
            )}
        </ModalDialog>
    );
}
