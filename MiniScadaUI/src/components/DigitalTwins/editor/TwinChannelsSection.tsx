import type { IDeviceConfig } from '../../../types';
import { FormSectionLayout } from '../../layout';
import { Button, FormField, Input, KeyValueListEditor, Select } from '../../ui';
import type { ChannelBindingDraft } from '../../../hooks/useTwinDraftEditor';
import styles from '../TwinModal.module.css';

interface ChannelBindingDraftCardProps {
    readonly chDraft: ChannelBindingDraft;
    readonly index: number;
    readonly devices: readonly IDeviceConfig[];
    readonly onRemoveChannelBinding: (id: string) => void;
    readonly onDeviceChange: (draftId: string, deviceId: string) => void;
    readonly onChannelChange: (draftId: string, deviceId: string, channelId: string) => void;
    readonly onUpdateBindingField: (draftId: string, field: 'role' | 'label', val: string) => void;
    readonly onAddChannelMeta: (draftId: string) => void;
    readonly onUpdateChannelMeta: (
        draftId: string,
        metaId: string,
        field: 'key' | 'value',
        val: string,
    ) => void;
    readonly onRemoveChannelMeta: (draftId: string, metaId: string) => void;
}

function ChannelBindingDraftCard({
    chDraft,
    index,
    devices,
    onRemoveChannelBinding,
    onDeviceChange,
    onChannelChange,
    onUpdateBindingField,
    onAddChannelMeta,
    onUpdateChannelMeta,
    onRemoveChannelMeta,
}: ChannelBindingDraftCardProps) {
    const selectedDevice = devices.find((d) => d.device_id === chDraft.device_id);
    const deviceChannels = selectedDevice?.channels || [];

    return (
        <div className={styles.channelDraftBox}>
            <div className={styles.channelDraftTop}>
                <span className={styles.channelDraftIndex}>Канал #{index + 1}</span>
                <Button
                    variant="danger"
                    size="sm"
                    onClick={() => onRemoveChannelBinding(chDraft.id)}
                >
                    Удалить из двойника
                </Button>
            </div>

            <div className={styles.channelDraftGrid}>
                <FormField label="Источник (device_id)">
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

                <FormField label="Канал источника (channel_id)">
                    <Select
                        value={chDraft.channel_id}
                        onChange={(e) =>
                            onChannelChange(chDraft.id, chDraft.device_id, e.target.value)
                        }
                        options={[
                            { value: '', label: '— Выберите канал —' },
                            ...deviceChannels.map((c) => ({
                                value: c.channel_id,
                                label: `[${c.type}] ${c.alias || c.name} (${c.channel_id})`,
                            })),
                        ]}
                    />
                </FormField>

                <FormField label="Роль / ключ в двойнике (role)">
                    <Input
                        type="text"
                        value={chDraft.role}
                        onChange={(e) =>
                            onUpdateBindingField(chDraft.id, 'role', e.target.value)
                        }
                        placeholder="discharge_pressure"
                    />
                </FormField>

                <FormField label="Отображаемое имя (label)">
                    <Input
                        type="text"
                        value={chDraft.label}
                        onChange={(e) =>
                            onUpdateBindingField(chDraft.id, 'label', e.target.value)
                        }
                        placeholder="Давление на выкиде насоса"
                    />
                </FormField>
            </div>

            <div className={styles.channelMetaEditor}>
                <div className={styles.channelMetaHeader}>
                    <span className={styles.fieldLabel}>
                        Метаданные канала (группа, уставки, теги):
                    </span>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onAddChannelMeta(chDraft.id)}
                    >
                        + Мета-тег канала
                    </Button>
                </div>

                {chDraft.metaDrafts.length > 0 && (
                    <KeyValueListEditor
                        items={chDraft.metaDrafts}
                        compact
                        keyPlaceholder="Ключ (напр. group)"
                        valuePlaceholder="Значение (напр. Гидравлика)"
                        removeTitle="Удалить мета-тег"
                        onChange={(metaId, field, nextVal) =>
                            onUpdateChannelMeta(
                                chDraft.id,
                                metaId,
                                field,
                                nextVal,
                            )
                        }
                        onRemove={(metaId) =>
                            onRemoveChannelMeta(chDraft.id, metaId)
                        }
                    />
                )}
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
    readonly onUpdateBindingField: (draftId: string, field: 'role' | 'label', val: string) => void;
    readonly onAddChannelMeta: (draftId: string) => void;
    readonly onUpdateChannelMeta: (
        draftId: string,
        metaId: string,
        field: 'key' | 'value',
        val: string,
    ) => void;
    readonly onRemoveChannelMeta: (draftId: string, metaId: string) => void;
}

export function TwinChannelsSection({
    channelDrafts,
    devices,
    onAddChannelBinding,
    onRemoveChannelBinding,
    onDeviceChange,
    onChannelChange,
    onUpdateBindingField,
    onAddChannelMeta,
    onUpdateChannelMeta,
    onRemoveChannelMeta,
}: TwinChannelsSectionProps) {
    return (
        <FormSectionLayout
            title={`3. Сгруппированные каналы и метаданные каналов (${channelDrafts.length})`}
            actionSlot={
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onAddChannelBinding}
                >
                    + Привязать канал
                </Button>
            }
            hint={
                channelDrafts.length === 0 &&
                'Нажмите «+ Привязать канал», чтобы выбрать существующие каналы из любых источников Modbus и задать для них роль и метаинформацию.'
            }
        >
            {channelDrafts.length > 0 && (
                <div className={styles.channelDraftsContainer}>
                    {channelDrafts.map((chDraft, index) => (
                        <ChannelBindingDraftCard
                            key={chDraft.id}
                            chDraft={chDraft}
                            index={index}
                            devices={devices}
                            onRemoveChannelBinding={onRemoveChannelBinding}
                            onDeviceChange={onDeviceChange}
                            onChannelChange={onChannelChange}
                            onUpdateBindingField={onUpdateBindingField}
                            onAddChannelMeta={onAddChannelMeta}
                            onUpdateChannelMeta={onUpdateChannelMeta}
                            onRemoveChannelMeta={onRemoveChannelMeta}
                        />
                    ))}
                </div>
            )}
        </FormSectionLayout>
    );
}

export default TwinChannelsSection;
