import type { IDeviceConfig } from '../../../types';
import { FormSectionLayout } from '../../../components/layout';
import { Button, FormField, Input, Select } from '../../../components/ui';
import type { ChannelBindingDraft } from '../hooks/useTwinDraftEditor';
import styles from './TwinModal.module.css';

const DTDL_SCHEMA_OPTIONS = [
    { value: 'double', label: 'double (число с плавающей точкой)' },
    { value: 'float', label: 'float' },
    { value: 'integer', label: 'integer (целое число)' },
    { value: 'boolean', label: 'boolean (дискретный флаг)' },
    { value: 'string', label: 'string (строка)' },
    { value: 'long', label: 'long' },
    { value: 'dateTime', label: 'dateTime' },
];

interface ChannelBindingDraftCardProps {
    readonly chDraft: ChannelBindingDraft;
    readonly index: number;
    readonly devices: readonly IDeviceConfig[];
    readonly onRemoveChannelBinding: (id: string) => void;
    readonly onDeviceChange: (draftId: string, deviceId: string) => void;
    readonly onChannelChange: (draftId: string, deviceId: string, channelId: string) => void;
    readonly onUpdateBindingField: (
        draftId: string,
        field: 'name' | 'label' | 'schema' | 'unit',
        val: string,
    ) => void;
}

function ChannelBindingDraftCard({
    chDraft,
    index,
    devices,
    onRemoveChannelBinding,
    onDeviceChange,
    onChannelChange,
    onUpdateBindingField,
}: ChannelBindingDraftCardProps) {
    const selectedDevice = devices.find((d) => d.device_id === chDraft.device_id);
    const deviceChannels = selectedDevice?.channels || [];

    return (
        <div className={styles.channelDraftBox}>
            <div className={styles.channelDraftTop}>
                <span className={styles.channelDraftIndex}>Поток телеметрии #{index + 1}</span>
                <Button
                    variant="danger"
                    size="sm"
                    onClick={() => onRemoveChannelBinding(chDraft.id)}
                >
                    Удалить поток
                </Button>
            </div>

            <div className={styles.channelDraftGrid}>
                <FormField label="Устройство Modbus (device_id) *">
                    <Select
                        value={chDraft.device_id}
                        onChange={(e) => onDeviceChange(chDraft.id, e.target.value)}
                        options={[
                            { value: '', label: '— Выберите устройство —' },
                            ...devices.map((dev) => ({
                                value: dev.device_id,
                                label: `${dev.name} (${dev.device_id})`,
                            })),
                        ]}
                    />
                </FormField>

                <FormField label="Канал источника (channel_id) *">
                    <Select
                        value={chDraft.channel_id}
                        disabled={!chDraft.device_id}
                        onChange={(e) =>
                            onChannelChange(chDraft.id, chDraft.device_id, e.target.value)
                        }
                        options={[
                            {
                                value: '',
                                label: chDraft.device_id
                                    ? '— Выберите канал —'
                                    : 'Сначала выберите устройство',
                            },
                            ...deviceChannels.map((c) => ({
                                value: c.channel_id,
                                label: `${c.alias || c.name || c.channel_id} [${c.type || 'AI'}]`,
                            })),
                        ]}
                    />
                </FormField>

                <FormField label="Имя потока (name) *">
                    <Input
                        type="text"
                        value={chDraft.name}
                        onChange={(e) => onUpdateBindingField(chDraft.id, 'name', e.target.value)}
                        placeholder="например, discharge_pressure"
                        required
                    />
                </FormField>

                <FormField label="Отображаемое имя (label)">
                    <Input
                        type="text"
                        value={chDraft.label}
                        onChange={(e) => onUpdateBindingField(chDraft.id, 'label', e.target.value)}
                        placeholder="например, Давление в магистрали"
                    />
                </FormField>

                <FormField label="Схема DTDL (schema)">
                    <Select
                        value={chDraft.schema || 'double'}
                        onChange={(e) => onUpdateBindingField(chDraft.id, 'schema', e.target.value)}
                        options={DTDL_SCHEMA_OPTIONS}
                    />
                </FormField>

                <FormField label="Единица измерения (unit)">
                    <Input
                        type="text"
                        value={chDraft.unit || ''}
                        onChange={(e) => onUpdateBindingField(chDraft.id, 'unit', e.target.value)}
                        placeholder="например, bar, degC, rpm"
                    />
                </FormField>
            </div>
        </div>
    );
}

export interface TwinChannelsSectionProps {
    readonly channelDrafts: readonly ChannelBindingDraft[];
    readonly devices: readonly IDeviceConfig[];
    readonly onAddChannelBinding: () => void;
    readonly onRemoveChannelBinding: (id: string) => void;
    readonly onDeviceChange: (draftId: string, deviceId: string) => void;
    readonly onChannelChange: (draftId: string, deviceId: string, channelId: string) => void;
    readonly onUpdateBindingField: (
        draftId: string,
        field: 'name' | 'label' | 'schema' | 'unit',
        val: string,
    ) => void;
}

export function TwinChannelsSection({
    channelDrafts,
    devices,
    onAddChannelBinding,
    onRemoveChannelBinding,
    onDeviceChange,
    onChannelChange,
    onUpdateBindingField,
}: TwinChannelsSectionProps) {
    return (
        <FormSectionLayout
            title={`2. Потоки телеметрии DTDL (Telemetry: ${channelDrafts.length})`}
            actionSlot={
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onAddChannelBinding}
                >
                    + Добавить поток телеметрии
                </Button>
            }
            hint={
                channelDrafts.length === 0 &&
                'Потоки телеметрии датчиков не настроены. Добавьте привязку к каналам Modbus.'
            }
        >
            {channelDrafts.length > 0 && (
                <div className={styles.channelDraftsContainer}>
                    {channelDrafts.map((ch, index) => (
                        <ChannelBindingDraftCard
                            key={ch.id}
                            chDraft={ch}
                            index={index}
                            devices={devices}
                            onRemoveChannelBinding={onRemoveChannelBinding}
                            onDeviceChange={onDeviceChange}
                            onChannelChange={onChannelChange}
                            onUpdateBindingField={onUpdateBindingField}
                        />
                    ))}
                </div>
            )}
        </FormSectionLayout>
    );
}
