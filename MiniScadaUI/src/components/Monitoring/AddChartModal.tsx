import { useState, useMemo, useEffect, type FormEvent } from 'react';
import { useDevices } from '../../store/useDeviceConfigStore.ts';
import type { ChartChannelType, IChartConfig } from '../../types/monitoring.ts';
import { getChannelModbusMeta } from '../../utils/deviceAdapter.ts';
import { AlertBanner } from '../ui/AlertBanner/AlertBanner.tsx';
import { Button } from '../ui/Button/Button.tsx';
import { EmptyState } from '../ui/EmptyState/EmptyState.tsx';
import { FormField } from '../ui/FormField/FormField.tsx';
import { Input } from '../ui/Input/Input.tsx';
import { ModalDialog } from '../ui/ModalDialog/ModalDialog.tsx';
import { Select } from '../ui/Select/Select.tsx';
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

    // Выбираем первое доступное устройство по умолчанию при открытии
    useEffect(() => {
        if (isOpen && devices.length > 0 && !selectedDeviceId) {
            setSelectedDeviceId(devices[0].device_id);
        }
    }, [isOpen, devices, selectedDeviceId]);

    const activeDevice = useMemo(
        () => devices.find((d) => d.device_id === selectedDeviceId),
        [devices, selectedDeviceId],
    );

    // Доступные каналы: только аналоговые (AI) и дискретные входы (DI)
    const availableChannels = useMemo(() => {
        if (!activeDevice || !Array.isArray(activeDevice.channels)) {
            return [];
        }
        return activeDevice.channels.filter((ch) => ch.type === 'AI' || ch.type === 'DI');
    }, [activeDevice]);

    // При смене устройства сбрасываем или выбираем первый валидный канал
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

    // Проверка, добавлен ли уже этот сигнал на текущую панель
    const isAlreadyAdded = useMemo(() => {
        return existingCharts.some(
            (c) => c.device_id === selectedDeviceId && c.channel_id === selectedChannelId,
        );
    }, [existingCharts, selectedDeviceId, selectedChannelId]);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!selectedDeviceId || !selectedChannel || isAlreadyAdded) {
            return;
        }

        const channelType = selectedChannel.type as ChartChannelType;
        // Извлечение единицы измерения через адаптер без перебора альтернативных свойств
        const { unit } = getChannelModbusMeta(selectedChannel);

        onAdd({
            device_id: selectedDeviceId,
            channel_id: selectedChannel.channel_id,
            channel_type: channelType,
            custom_title: customTitle.trim() || selectedChannel.name || selectedChannel.channel_id,
            unit: unit || undefined,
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
            {devices.length === 0 ? (
                <EmptyState
                    compact
                    title="Отсутствуют доступные устройства"
                    description="В текущем рабочем пространстве отсутствуют сконфигурированные устройства. Перейдите на вкладку «Устройства» и добавьте Modbus-источники."
                />
            ) : (
                <form
                    className={styles.modalForm}
                    onSubmit={handleSubmit}
                >
                    <FormField
                        label="Устройство (Modbus TCP)"
                        htmlFor="select-device"
                    >
                        <Select
                            id="select-device"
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
                        </Select>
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
                        <Select
                            id="select-channel"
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
                                        [{ch.type}] {ch.name || ch.channel_id}
                                        {alreadyOnBoard ? ' — (уже добавлен)' : ''}
                                    </option>
                                );
                            })}
                        </Select>
                    </FormField>

                    <FormField
                        label="Пользовательское наименование графика (необязательно)"
                        htmlFor="input-custom-title"
                        helperText="По умолчанию используется наименование канала"
                    >
                        <Input
                            id="input-custom-title"
                            type="text"
                            placeholder={
                                selectedChannel?.name || 'Например: Давление в контуре охлаждения'
                            }
                            value={customTitle}
                            onChange={(e) => setCustomTitle(e.target.value)}
                        />
                    </FormField>

                    {isAlreadyAdded && (
                        <AlertBanner variant="error">
                            Данный канал уже присутствует на текущей панели мониторинга.
                        </AlertBanner>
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
                            type="submit"
                            variant="primary"
                            size="md"
                            disabled={!selectedDeviceId || !selectedChannelId || isAlreadyAdded}
                        >
                            Добавить график
                        </Button>
                    </div>
                </form>
            )}
        </ModalDialog>
    );
}

export default AddChartModal;
