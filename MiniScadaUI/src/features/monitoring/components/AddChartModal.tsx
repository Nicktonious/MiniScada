import { useState, useMemo, type FormEvent } from 'react';
import { useDevices } from '../../../store/useDeviceConfigStore.ts';
import { useDashboardStore } from '../../../store/useDashboardStore.ts';
import type { ChartChannelType } from '../../../types/monitoring.ts';
import { getChannelModbusMeta } from '../../devices/utils/deviceAdapter.ts';
import {
    AlertBanner,
    Button,
    EmptyState,
    FormField,
    Input,
    ModalDialog,
    Select,
} from '../../../components/ui';
import styles from './Monitoring.module.css';

export interface IAddChartModalProps {
    readonly isOpen: boolean;
    readonly onClose: () => void;
}

export function AddChartModal({ isOpen, onClose }: IAddChartModalProps) {
    const devices = useDevices();
    const charts = useDashboardStore((state) => state.charts);
    const addChart = useDashboardStore((state) => state.addChart);

    const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
    const [selectedChannelId, setSelectedChannelId] = useState<string>('');
    const [customTitle, setCustomTitle] = useState<string>('');

    // Вычисляемое активное устройство (Derived State): выбранное или первое доступное
    const activeDevice = useMemo(
        () => devices.find((d) => d.device_id === selectedDeviceId) || devices[0],
        [devices, selectedDeviceId],
    );
    const effectiveDeviceId = activeDevice?.device_id || '';

    // Доступные каналы: только аналоговые (AI) и дискретные входы (DI)
    const availableChannels = useMemo(() => {
        if (!activeDevice || !Array.isArray(activeDevice.channels)) {
            return [];
        }
        return activeDevice.channels.filter((ch) => ch.type === 'AI' || ch.type === 'DI');
    }, [activeDevice]);

    // Вычисляемый активный канал (Derived State): выбранный или первый из доступных
    const activeChannel = useMemo(
        () => availableChannels.find((c) => c.channel_id === selectedChannelId) || availableChannels[0],
        [availableChannels, selectedChannelId],
    );
    const effectiveChannelId = activeChannel?.channel_id || '';

    // Проверка, добавлен ли уже этот сигнал на текущую панель
    const isAlreadyAdded = useMemo(() => {
        return charts.some(
            (c) => c.device_id === effectiveDeviceId && c.channel_id === effectiveChannelId,
        );
    }, [charts, effectiveDeviceId, effectiveChannelId]);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!effectiveDeviceId || !activeChannel || isAlreadyAdded) {
            return;
        }

        const channelType = activeChannel.type as ChartChannelType;
        const { unit } = getChannelModbusMeta(activeChannel);

        addChart({
            device_id: effectiveDeviceId,
            channel_id: activeChannel.channel_id,
            channel_type: channelType,
            custom_title: customTitle.trim() || activeChannel.name || activeChannel.channel_id,
            unit: unit || undefined,
        });

        setCustomTitle('');
        setSelectedChannelId('');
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
                            value={effectiveDeviceId}
                            onChange={(e) => {
                                setSelectedDeviceId(e.target.value);
                                setSelectedChannelId('');
                            }}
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
                            value={effectiveChannelId}
                            disabled={availableChannels.length === 0}
                            onChange={(e) => setSelectedChannelId(e.target.value)}
                        >
                            {availableChannels.map((ch) => {
                                const alreadyOnBoard = charts.some(
                                    (c) =>
                                        c.device_id === effectiveDeviceId &&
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
                                activeChannel?.name || 'Например: Давление в контуре охлаждения'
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
                            disabled={!effectiveDeviceId || !effectiveChannelId || isAlreadyAdded}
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
