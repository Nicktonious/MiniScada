import { useState, type FormEvent } from 'react';
import type { IDeviceConfig } from '../../../types';
import {
    TWIN_RELATION_LABELS,
    TWIN_TYPE_LABELS,
    type IDigitalTwin,
} from '../../../types/digitalTwin';
import {
    AlertBanner,
    Button,
    FormField,
    Input,
    KeyValueListEditor,
    Select,
    type IKeyValueDraftItem,
} from '../../../components/ui';
import { FormSectionLayout } from '../../../components/layout';
import { TwinChannelsSection } from './TwinChannelsSection';
import {
    useTwinDraftEditor,
    type RelationDraft,
} from '../hooks/useTwinDraftEditor';
import styles from './TwinModal.module.css';

const RELATION_TYPE_OPTIONS = Object.entries(TWIN_RELATION_LABELS).map(([k, label]) => ({
    value: k,
    label,
}));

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

export function TwinGeneralSection({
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
        <FormSectionLayout title="1. Паспорт цифрового двойника (DTDL v2.0)">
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
                        placeholder="Насосная станция подачи №1"
                        required
                    />
                </FormField>

                <FormField label="Тип узла">
                    <Select
                        value={type}
                        onChange={(e) => onTypeChange(e.target.value)}
                        options={Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => ({
                            value: key,
                            label: `${label} (${key})`,
                        }))}
                    />
                </FormField>

                <FormField label="DTMI идентификатор модели (DTDL) *">
                    <Input
                        type="text"
                        value={dtdlModelId}
                        onChange={(e) => onDtdlModelIdChange(e.target.value)}
                        placeholder="dtmi:miniscada:models:equipment;2"
                        required
                    />
                </FormField>

                <FormField
                    label="Описание"
                    fullWidth
                >
                    <Input
                        type="text"
                        value={description}
                        onChange={(e) => onDescriptionChange(e.target.value)}
                        placeholder="Назначение агрегата или технологического узла"
                    />
                </FormField>
            </div>
        </FormSectionLayout>
    );
}

interface TwinPropertiesSectionProps {
    readonly propertyDrafts: readonly IKeyValueDraftItem[];
    readonly onAddProperty: () => void;
    readonly onUpdateProperty: (id: string, field: 'key' | 'value', val: string) => void;
    readonly onRemoveProperty: (id: string) => void;
}

export function TwinPropertiesSection({
    propertyDrafts,
    onAddProperty,
    onUpdateProperty,
    onRemoveProperty,
}: TwinPropertiesSectionProps) {
    return (
        <FormSectionLayout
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
        </FormSectionLayout>
    );
}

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

export function TwinRelationsSection({
    relationDrafts,
    existingTwinIds,
    currentTwinId,
    onAddRelation,
    onUpdateRelation,
    onRemoveRelation,
}: TwinRelationsSectionProps) {
    const availableTwinTargets = existingTwinIds.filter((id) => id !== currentTwinId.trim());

    return (
        <FormSectionLayout
            title={`4. Связи в графе топологии (${relationDrafts.length})`}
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
                'Связи между цифровыми двойниками не заданы.'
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
                                list="existing-twins-datalist"
                                placeholder="ID целевого двойника (target_twin_id)"
                                value={rel.target_twin_id}
                                onChange={(e) =>
                                    onUpdateRelation(rel.id, 'target_twin_id', e.target.value)
                                }
                            />
                            <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                onClick={() => onRemoveRelation(rel.id)}
                                title="Удалить связь"
                            >
                                ✕
                            </Button>
                        </div>
                    ))}
                    <datalist id="existing-twins-datalist">
                        {availableTwinTargets.map((id) => (
                            <option
                                key={id}
                                value={id}
                            />
                        ))}
                    </datalist>
                </div>
            )}
        </FormSectionLayout>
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

            <div className={styles.editorFooter}>
                <Button
                    variant="secondary"
                    onClick={onCancel}
                    disabled={isSaving}
                >
                    Отмена
                </Button>
                <Button
                    type="submit"
                    variant="primary"
                    disabled={isSaving}
                >
                    {isSaving ? 'Сохранение...' : 'Сохранить цифровой двойник'}
                </Button>
            </div>
        </form>
    );
}

export default TwinEditor;
