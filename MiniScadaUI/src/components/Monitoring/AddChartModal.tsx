import { useState, useMemo, useEffect } from 'react';
import { useDevices } from '../../store/useDeviceConfigStore.ts';
import type { ChartChannelType, IChartConfig } from '../../types/monitoring.ts';
import { Button } from '../ui/Button/Button.tsx';
import { FormField } from '../ui/FormField/FormField.tsx';
import { ModalDialog } from '../ui/ModalDialog/ModalDialog.tsx';
import styles from './Monitoring.module.css';

export interface IAddChartModalProps {
    readonly isOpen: boolean;
    readonly onClose: () => void;
    readonly onAdd: (chart: Omit<IChartConfig, 'id'>) => void;
    readonly existingCharts: readonly IChartConfig[];
}

export function AddChartModal({ isOpen, onClose, onAdd, existingCharts }: IAddChartModalProps) {
    const devices = useDevices();

    const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
    const [selectedChannelId, setSelectedChannelId] = useState<string>('');
    const [customTitle, setCustomTitle] = useState<string>('');

    // Выбираем первое доступное устройство по умолчанию
    useEffect(() => {
        if (isOpen && devices.length > 0 && !selectedDeviceId) {
            setSelectedDeviceId(devices[0].device_id);
        }
    }, [isOpen, devices, selectedDeviceId]);

    const activeDevice = useMemo(
        () => devices.find((d) => d.device_id === selectedDeviceId),
        [devices, selectedDeviceId],
    );

    // Доступные каналы (только AI и DI, DO исключаются согласно ТЗ)
    const availableChannels = useMemo(() => {
        if (!activeDevice || !Array.isArray(activeDevice.channels)) {
            return [];
        }
        return activeDevice.channels.filter((ch) => ch.type === 'AI' || ch.type === 'DI');
    }, [activeDevice]);

    // При смене устройства сбрасываем или выбираем первый канал
    useEffect(() => {
        if (availableChannels.length > 0) {
            const currentValid = availableChannels.some((c) => c.channel_id === selectedChannelId);
            if (!currentValid) {
                setSelectedChannelId(availableChannels[0].channel_id);
            }
        } else {
            setSelectedChannelId('');
        }
    }, [availableChannels, selectedChannelId]);

    const selectedChannel = useMemo(
        () => availableChannels.find((c) => c.channel_id === selectedChannelId),
        [availableChannels, selectedChannelId],
    );

    // Проверка, добавлен ли уже этот канал
    const isAlreadyAdded = useMemo(() => {
        return existingCharts.some(
            (c) => c.device_id === selectedDeviceId && c.channel_id === selectedChannelId,
        );
    }, [existingCharts, selectedDeviceId, selectedChannelId]);

    const handleConfirm = () => {
        if (!selectedDeviceId || !selectedChannel || isAlreadyAdded) {
            return;
        }

        const channelType = selectedChannel.type as ChartChannelType;
        const unit =
            'physical_range' in selectedChannel && selectedChannel.physical_range?.unit
                ? selectedChannel.physical_range.unit
                : 'unit' in selectedChannel
                  ? (selectedChannel.unit as string | undefined)
                  : undefined;

        onAdd({
            device_id: selectedDeviceId,
            channel_id: selectedChannel.channel_id,
            channel_type: channelType,
            custom_title: customTitle.trim() || selectedChannel.name || selectedChannel.channel_id,
            unit,
        });

        // Сброс и закрытие
        setCustomTitle('');
        onClose();
    };

    return (
        <ModalDialog
            isOpen={isOpen}
            onClose={onClose}
            title="Добавить технологический сигнал на дашборд"
        >
            <div className={styles.modalContent}>
                {devices.length === 0 ? (
                    <div className={styles.modalEmpty}>
                        <p>
                            В текущем рабочем пространстве отсутствуют сконфигурированные
                            устройства.
                        </p>
                        <p className={styles.modalSubtext}>
                            Сначала перейдите на вкладку «Устройства» и добавьте Modbus-источники.
                        </p>
                    </div>
                ) : (
                    <>
                        <FormField
                            label="Устройство (Modbus TCP)"
                            htmlFor="select-device"
                        >
                            <select
                                id="select-device"
                                className={styles.modalSelect}
                                value={selectedDeviceId}
                                onChange={(e) => setSelectedDeviceId(e.target.value)}
                            >
                                {devices.map((dev) => (
                                    <option
                                        key={dev.device_id}
                                        value={dev.device_id}
                                    >
                                        {dev.name || dev.device_id} ({dev.device_id})
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        <FormField
                            label="Технологический сигнал (Канал AI / DI)"
                            htmlFor="select-channel"
                            helperText={
                                availableChannels.length === 0
                                    ? 'У данного устройства нет сигналов типа AI или DI'
                                    : undefined
                            }
                        >
                            <select
                                id="select-channel"
                                className={styles.modalSelect}
                                value={selectedChannelId}
                                disabled={availableChannels.length === 0}
                                onChange={(e) => setSelectedChannelId(e.target.value)}
                            >
                                {availableChannels.map((ch) => {
                                    const alreadyOnBoard = existingCharts.some(
                                        (c) =>
                                            c.device_id === selectedDeviceId &&
                                            c.channel_id === ch.channel_id,
                                    );
                                    return (
                                        <option
                                            key={ch.channel_id}
                                            value={ch.channel_id}
                                        >
                                            [{ch.type}] {ch.name || ch.channel_id}{' '}
                                            {alreadyOnBoard ? '— (уже добавлен)' : ''}
                                        </option>
                                    );
                                })}
                            </select>
                        </FormField>

                        <FormField
                            label="Пользовательское наименование графика (необязательно)"
                            htmlFor="input-custom-title"
                            helperText="По умолчанию используется наименование канала"
                        >
                            <input
                                id="input-custom-title"
                                type="text"
                                className={styles.modalInput}
                                placeholder={
                                    selectedChannel?.name ||
                                    'Например: Давление в контуре охлаждения'
                                }
                                value={customTitle}
                                onChange={(e) => setCustomTitle(e.target.value)}
                            />
                        </FormField>

                        {isAlreadyAdded && (
                            <div className={styles.modalWarningAlert}>
                                ⚠ Данный канал уже присутствует на текущей панели мониторинга.
                            </div>
                        )}

                        <div className={styles.modalFooterActions}>
                            <Button
                                variant="secondary"
                                size="md"
                                onClick={onClose}
                            >
                                Отмена
                            </Button>
                            <Button
                                variant="primary"
                                size="md"
                                disabled={!selectedDeviceId || !selectedChannelId || isAlreadyAdded}
                                onClick={handleConfirm}
                            >
                                Добавить график
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </ModalDialog>
    );
}
