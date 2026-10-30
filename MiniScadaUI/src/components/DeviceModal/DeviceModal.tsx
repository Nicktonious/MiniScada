import { useDeviceById } from '../../store/useDeviceConfigStore';
import DeviceCard from '../DeviceCard/DeviceCard';
import { useDevicesView } from '../DeviceOverview/DevicesViewContext';
import { ModalDialog } from '../ui';

/**
 * Модальное окно карточки конкретного Modbus-источника (`DeviceCard`) на базе `ModalDialog`.
 */
export default function DeviceModal() {
    const { activeModal, closeModal } = useDevicesView();
    const device = useDeviceById(activeModal?.deviceId);

    const modalTitle =
        activeModal?.mode === 'edit'
            ? 'Редактирование каналов источника Modbus'
            : 'Карточка источника Modbus';

    return (
        <ModalDialog
            isOpen={Boolean(device)}
            title={modalTitle}
            onClose={closeModal}
        >
            {device && <DeviceCard device={device} />}
        </ModalDialog>
    );
}
