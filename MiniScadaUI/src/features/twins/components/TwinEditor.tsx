import { memo, useState, type FormEvent, type ReactNode } from 'react';
import type { IDeviceConfig } from '../../../types';
import {
    TWIN_RELATION_LABELS,
    TWIN_TYPE_LABELS,
    type IDigitalTwin,
} from '../../../types/digitalTwin';
import type { ChannelBindingDraft } from '../utils/twinDraftValidation';
import {
    AlertBanner,
    Button,
    FormField,
    Input,
    KeyValueListEditor,
    ModalFooter,
    Select,
    type IKeyValueDraftItem,
} from '../../../components/ui';
import {
    useTwinDraftEditor,
    type RelationDraft,
} from '../hooks/useTwinDraftEditor';
import styles from './TwinEditor.module.css';

const RELATION_TYPE_OPTIONS = Object.entries(TWIN_RELATION_LABELS).map(([k, label]) => ({
    value: k,
    label,
}));

interface SectionBoxProps {
    readonly title: string;
    readonly actionSlot?: ReactNode;
    readonly hint?: ReactNode;
    readonly children?: ReactNode;
}

function SectionBox({ title, actionSlot, hint, children }: SectionBoxProps) {
    return (
        <section className={styles.editorSection}>
            <div className={styles.sectionHeaderRow}>
                <h4 className={styles.sectionSubTitle}>{title}</h4>
                {actionSlot}
            </div>
            {hint && <p className={styles.emptyHint}>{hint}</p>}
            {children}
        </section>
    );
}

// -----------------------------------------------------------------------------
// 1. Секция общих паспортных данных двойника
// -----------------------------------------------------------------------------
interface TwinGeneralSectionProps {
    readonly twinId: string;
    readonly name: string;
    readonly type: string;
    readonly dtdlModelId: string;
    readonly description: string;
    readonly onTwinIdChange: (value: string) => void;
    readonly onNameChange: (value: string) => void;
    readonly onTypeChange: (value: string) => void;
    readonly onDtdlModelIdChange: (value: string) => void;
    readonly onDescriptionChange: (value: string) => void;
}

function TwinGeneralSection({
    twinId,
    name,
    type,
    dtdlModelId,
    description,
    onTwinIdChange,
    onNameChange,
    onTypeChange,
    onDtdlModelIdChange,
    onDescriptionChange,
}: TwinGeneralSectionProps) {
    return (
        <SectionBox title="1. Паспорт цифрового двойника (DTDL v2.0)">
            <div className={styles.formGrid}>
                <FormField label="ID двойника (twin_id) *">
                    <Input
                        type="text"
                        value={twinId}
                        onChange={(e) => onTwinIdChange(e.target.value)}
                        placeholder="pump_station_1"
                        required
                    />
                </FormField>

                <FormField label="Наименование *">
                    <Input
                        type="text"
                        value={name}
                        onChange={(e) => onNameChange(e.target.value)}
                        placeholder="Насосная станция №1"
                        required
                    />
                </FormField>

                <FormField label="Тип оборудования *">
                    <Select
                        value={type}
                        onChange={(e) => onTypeChange(e.target.value)}
                        options={Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => ({
                            value: key,
                            label,
                        }))}
                    />
                </FormField>

                <FormField label="DTDL Model ID (dtmi) *">
                    <Input
                        type="text"
                        value={dtdlModelId}
                        onChange={(e) => onDtdlModelIdChange(e.target.value)}
                        placeholder="dtmi:miniscada:PumpStation;1"
                        required
                    />
                </FormField>
            </div>

            <FormField label="Описание (опционально)">
                <textarea
                    className={styles.textarea}
                    value={description}
                    onChange={(e) => onDescriptionChange(e.target.value)}
                    placeholder="Краткое назначение и расположение двойника"
                    rows={2}
                />
            </FormField>
        </SectionBox>
    );
}

// -----------------------------------------------------------------------------
// 2. Секция привязки потоков телеметрии Modbus к DTDL свойствам
// -----------------------------------------------------------------------------
interface ChannelBindingDraftCardProps {
    readonly chDraft: ChannelBindingDraft;
    readonly index: number;
    readonly devices: readonly IDeviceConfig[];
    readonly onRemoveChannelBinding: (id: string) => void;
    readonly onDeviceChange: (id: string, deviceId: string) => void;
    readonly onChannelChange: (id: string, channelId: string) => void;
    readonly onUpdateBindingField: (
        id: string,
        field: 'name' | 'label' | 'unit',
        value: string,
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
                    title="Удалить привязку этого потока"
                >
                    ✕
                </Button>
            </div>

            <div className={styles.formGrid}>
                <FormField label="Имя DTDL телеметрии (name) *">
                    <Input
                        type="text"
                        value={chDraft.name}
                        onChange={(e) => onUpdateBindingField(chDraft.id, 'name', e.target.value)}
                        placeholder="pressure, rpm, current…"
                        required
                    />
                </FormField>

                <FormField label="Отображаемая подпись (label)">
                    <Input
                        type="text"
                        value={chDraft.label}
                        onChange={(e) => onUpdateBindingField(chDraft.id, 'label', e.target.value)}
                        placeholder="Давление на входе насоса"
                    />
                </FormField>

                <FormField label="Источник Modbus *">
                    <Select
                        value={chDraft.device_id}
                        onChange={(e) => onDeviceChange(chDraft.id, e.target.value)}
                        options={[
                            { value: '', label: '— Выберите устройство —' },
                            ...devices.map((d) => ({
                                value: d.device_id,
                                label: `${d.name || d.device_id} (${d.device_id})`,
                            })),
                        ]}
                    />
                </FormField>

                <FormField label="Канал телеметрии *">
                    <Select
                        value={chDraft.channel_id}
                        onChange={(e) => onChannelChange(chDraft.id, e.target.value)}
                        disabled={!chDraft.device_id}
                        options={[
                            { value: '', label: '— Выберите канал —' },
                            ...deviceChannels.map((c) => ({
                                value: c.channel_id,
                                label: `${c.name || c.alias || c.channel_id} [${c.type}]`,
                            })),
                        ]}
                    />
                </FormField>

                <FormField label="Ед. измерения (unit)">
                    <Input
                        type="text"
                        value={chDraft.unit}
                        onChange={(e) => onUpdateBindingField(chDraft.id, 'unit', e.target.value)}
                        placeholder="bar, °C, RPM, %"
                    />
                </FormField>
            </div>
        </div>
    );
}

interface TwinChannelsSectionProps {
    readonly channelDrafts: readonly ChannelBindingDraft[];
    readonly devices: readonly IDeviceConfig[];
    readonly onAddChannelBinding: () => void;
    readonly onRemoveChannelBinding: (id: string) => void;
    readonly onDeviceChange: (id: string, deviceId: string) => void;
    readonly onChannelChange: (id: string, channelId: string) => void;
    readonly onUpdateBindingField: (
        id: string,
        field: 'name' | 'label' | 'unit',
        value: string,
    ) => void;
}

function TwinChannelsSection({
    channelDrafts,
    devices,
    onAddChannelBinding,
    onRemoveChannelBinding,
    onDeviceChange,
    onChannelChange,
    onUpdateBindingField,
}: TwinChannelsSectionProps) {
    return (
        <SectionBox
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
        </SectionBox>
    );
}

// -----------------------------------------------------------------------------
// 3. Секция паспортных свойств (Properties)
// -----------------------------------------------------------------------------
interface TwinPropertiesSectionProps {
    readonly propertyDrafts: readonly IKeyValueDraftItem[];
    readonly onAddProperty: () => void;
    readonly onUpdateProperty: (id: string, key: string, value: string) => void;
    readonly onRemoveProperty: (id: string) => void;
}

function TwinPropertiesSection({
    propertyDrafts,
    onAddProperty,
    onUpdateProperty,
    onRemoveProperty,
}: TwinPropertiesSectionProps) {
    return (
        <SectionBox
            title={`3. Паспортные свойства (${propertyDrafts.length})`}
            actionSlot={
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onAddProperty}
                >
                    + Добавить свойство
                </Button>
            }
            hint={
                propertyDrafts.length === 0 &&
                'Статические свойства не заданы (например, location, max_pressure_bar).'
            }
        >
            {propertyDrafts.length > 0 && (
                <KeyValueListEditor
                    items={propertyDrafts}
                    keyPlaceholder="Ключ (например, location)"
                    valuePlaceholder="Значение (например, Цех №1)"
                    removeTitle="Удалить свойство"
                    onChange={onUpdateProperty}
                    onRemove={onRemoveProperty}
                />
            )}
        </SectionBox>
    );
}

// -----------------------------------------------------------------------------
// 4. Секция топологических связей графа (Relationships)
// -----------------------------------------------------------------------------
interface TwinRelationsSectionProps {
    readonly relationDrafts: readonly RelationDraft[];
    readonly existingTwinIds: readonly string[];
    readonly currentTwinId: string;
    readonly onAddRelation: () => void;
    readonly onUpdateRelation: (
        id: string,
        field: 'relation_type' | 'target_twin_id',
        val: string,
    ) => void;
    readonly onRemoveRelation: (id: string) => void;
}

function TwinRelationsSection({
    relationDrafts,
    existingTwinIds,
    currentTwinId,
    onAddRelation,
    onUpdateRelation,
    onRemoveRelation,
}: TwinRelationsSectionProps) {
    const availableTwinTargets = existingTwinIds.filter((id) => id !== currentTwinId.trim());

    return (
        <SectionBox
            title={`4. Топологические связи графа (${relationDrafts.length})`}
            actionSlot={
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onAddRelation}
                >
                    + Добавить связь
                </Button>
            }
            hint={
                relationDrafts.length === 0 &&
                'Связи с другими цифровыми двойниками не созданы. Добавьте связь для отображения топологии графа.'
            }
        >
            {relationDrafts.length > 0 && (
                <div className={styles.kvRowsList}>
                    {relationDrafts.map((rel) => (
                        <div
                            key={rel.id}
                            className={styles.kvRow}
                        >
                            <Select
                                value={rel.relation_type}
                                onChange={(e) =>
                                    onUpdateRelation(rel.id, 'relation_type', e.target.value)
                                }
                                options={RELATION_TYPE_OPTIONS}
                            />

                            <Input
                                type="text"
                                list={`twins-datalist-${rel.id}`}
                                value={rel.target_twin_id}
                                onChange={(e) =>
                                    onUpdateRelation(rel.id, 'target_twin_id', e.target.value)
                                }
                                placeholder="Целевой ID двойника…"
                            />

                            <Button
                                variant="danger"
                                size="sm"
                                onClick={() => onRemoveRelation(rel.id)}
                                title="Удалить связь"
                            >
                                ✕
                            </Button>
                        </div>
                    ))}

                    <datalist id="twins-datalist-global">
                        {availableTwinTargets.map((id) => (
                            <option
                                key={id}
                                value={id}
                            />
                        ))}
                    </datalist>
                </div>
            )}
        </SectionBox>
    );
}

export interface TwinEditorProps {
    readonly initialTwin: IDigitalTwin;
    readonly isCreateMode: boolean;
    readonly existingTwinIds: readonly string[];
    readonly devices: readonly IDeviceConfig[];
    readonly onSave: (originalTwinId: string, updatedTwin: IDigitalTwin) => Promise<void> | void;
    readonly onCancel: () => void;
}

/**
 * Редактор цифрового двойника: паспорт DTDL, привязки каналов, свойства и связи.
 */
export function TwinEditor({
    initialTwin,
    isCreateMode,
    existingTwinIds,
    devices,
    onSave,
    onCancel,
}: TwinEditorProps) {
    const [errorText, setErrorText] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const { state, actions } = useTwinDraftEditor({
        initialTwin,
        isCreateMode,
        existingTwinIds,
        devices,
    });

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setErrorText(null);

        const { error, twin } = actions.buildAndValidateDto();
        if (error || !twin) {
            setErrorText(error || 'Не удалось сформировать конфигурацию цифрового двойника');
            return;
        }

        try {
            setIsSaving(true);
            await onSave(initialTwin.twin_id, twin);
        } catch (err) {
            setErrorText(
                err instanceof Error ? err.message : 'Не удалось сохранить цифровой двойник',
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form
            className={styles.editorForm}
            onSubmit={handleSubmit}
        >
            {errorText && (
                <AlertBanner
                    variant="error"
                    onDismiss={() => setErrorText(null)}
                >
                    {errorText}
                </AlertBanner>
            )}

            <TwinGeneralSection
                twinId={state.twinId}
                name={state.name}
                type={state.type}
                dtdlModelId={state.dtdlModelId}
                description={state.description}
                onTwinIdChange={actions.setTwinId}
                onNameChange={actions.setName}
                onTypeChange={actions.setType}
                onDtdlModelIdChange={actions.setDtdlModelId}
                onDescriptionChange={actions.setDescription}
            />

            <TwinChannelsSection
                channelDrafts={state.channelDrafts}
                devices={devices}
                onAddChannelBinding={actions.handleAddChannelBinding}
                onRemoveChannelBinding={actions.handleRemoveChannelBinding}
                onDeviceChange={actions.handleDeviceChangeForBinding}
                onChannelChange={actions.handleChannelChangeForBinding}
                onUpdateBindingField={actions.handleUpdateBindingField}
            />

            <TwinPropertiesSection
                propertyDrafts={state.propertyDrafts}
                onAddProperty={actions.handleAddProperty}
                onUpdateProperty={actions.handleUpdateProperty}
                onRemoveProperty={actions.handleRemoveProperty}
            />

            <TwinRelationsSection
                relationDrafts={state.relationDrafts}
                existingTwinIds={existingTwinIds}
                currentTwinId={state.twinId}
                onAddRelation={actions.handleAddRelation}
                onUpdateRelation={actions.handleUpdateRelation}
                onRemoveRelation={actions.handleRemoveRelation}
            />

            <ModalFooter
                onCancel={onCancel}
                isSubmitting={isSaving}
                submitLabel={isCreateMode ? 'Создать цифровой двойник' : 'Сохранить изменения'}
            />
        </form>
    );
}

export default memo(TwinEditor);
