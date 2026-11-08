import { memo, useState } from 'react';
import type { ChannelType, RegisterTable } from '../../types';
import { cn } from '../../utils/cn';
import type { IChannelEditDraft } from '../../utils/deviceAdapter';
import { Button, Checkbox, FormField, Input, Select } from '../ui';
import styles from './DeviceChannelEditor.module.css';

export interface IChannelDraftRowProps {
    readonly draft: IChannelEditDraft;
    readonly index: number;
    readonly isSaving: boolean;
    readonly onUpdate: (uid: string, patch: Partial<IChannelEditDraft>) => void;
    readonly onTypeChange: (uid: string, nextType: ChannelType) => void;
    readonly onDelete: (uid: string) => void;
}

const AI_NUMERIC_FIELDS: readonly {
    readonly key: keyof Pick<
        IChannelEditDraft,
        'min_val' | 'max_val' | 'k_address' | 'k_default' | 'b_address' | 'b_default'
    >;
    readonly label: string;
    readonly isRegister?: boolean;
}[] = [
    { key: 'min_val', label: 'Мин. физ. (min)' },
    { key: 'max_val', label: 'Макс. физ. (max)' },
    { key: 'k_address', label: 'Регистр k (HR)', isRegister: true },
    { key: 'k_default', label: 'k (по умолч.)' },
    { key: 'b_address', label: 'Регистр b (HR)', isRegister: true },
    { key: 'b_default', label: 'b (по умолч.)' },
];

interface ChannelDraftToolbarProps {
    readonly draft: IChannelEditDraft;
    readonly index: number;
    readonly isSaving: boolean;
    readonly showAdvanced: boolean;
    readonly onToggleAdvanced: () => void;
    readonly onTypeChange: (uid: string, nextType: ChannelType) => void;
    readonly onUpdate: (uid: string, patch: Partial<IChannelEditDraft>) => void;
    readonly onDelete: (uid: string) => void;
}

function ChannelDraftToolbar({
    draft,
    index,
    isSaving,
    showAdvanced,
    onToggleAdvanced,
    onTypeChange,
    onUpdate,
    onDelete,
}: ChannelDraftToolbarProps) {
    return (
        <div className={styles.editorRowTop}>
            <div className={styles.editorChannelMeta}>
                <span className={styles.editorIndex}>#{index + 1}</span>
                <Select
                    className={styles.editorTypeSelect}
                    value={draft.type}
                    disabled={isSaving}
                    aria-label={`Тип канала ${draft.channel_id}`}
                    onChange={(e) => onTypeChange(draft.uid, e.target.value as ChannelType)}
                    options={[
                        { value: 'DI', label: 'DI (Вход)' },
                        { value: 'DO', label: 'DO (Выход)' },
                        { value: 'AI', label: 'AI (Аналог.)' },
                    ]}
                />
                {draft.isNew && <span className={styles.newBadge}>Новый</span>}

                <button
                    type="button"
                    className={styles.advancedToggleBtn}
                    onClick={onToggleAdvanced}
                    aria-expanded={showAdvanced}
                >
                    {showAdvanced ? '▾ Доп. параметры' : '▸ Доп. параметры'}
                </button>
            </div>

            <div className={styles.editorRowActions}>
                <Checkbox
                    label="Скрыть"
                    checked={draft.hidden}
                    disabled={isSaving}
                    onChange={(e) => onUpdate(draft.uid, { hidden: e.target.checked })}
                />

                <Button
                    variant="danger"
                    size="sm"
                    disabled={isSaving}
                    title="Удалить этот канал из конфигурации источника"
                    onClick={() => onDelete(draft.uid)}
                >
                    Удалить
                </Button>
            </div>
        </div>
    );
}

interface ChannelDraftAdvancedSectionProps {
    readonly draft: IChannelEditDraft;
    readonly isSaving: boolean;
    readonly onUpdate: (uid: string, patch: Partial<IChannelEditDraft>) => void;
}

function ChannelDraftAdvancedSection({
    draft,
    isSaving,
    onUpdate,
}: ChannelDraftAdvancedSectionProps) {
    const availableTables: readonly RegisterTable[] =
        draft.type === 'AI'
            ? ['input_registers', 'holding_registers']
            : ['discrete_inputs', 'coils'];

    return (
        <div className={styles.advancedSection}>
            <div className={styles.advancedFieldsGrid}>
                <FormField label="Паспортное имя (name)">
                    <Input
                        type="text"
                        value={draft.name}
                        disabled={isSaving}
                        placeholder={draft.channel_id}
                        onChange={(e) => onUpdate(draft.uid, { name: e.target.value })}
                    />
                </FormField>

                <FormField label="Таблица регистров Modbus">
                    <Select
                        value={draft.table}
                        disabled={isSaving}
                        onChange={(e) =>
                            onUpdate(draft.uid, {
                                table: e.target.value as RegisterTable,
                            })
                        }
                        options={availableTables.map((tbl) => ({
                            value: tbl,
                            label: tbl,
                        }))}
                    />
                </FormField>
            </div>

            {draft.type === 'AI' && (
                <div className={styles.editorAiParamsBox}>
                    {AI_NUMERIC_FIELDS.map(({ key, label, isRegister }) => (
                        <FormField
                            key={key}
                            label={label}
                        >
                            <Input
                                type="number"
                                step={isRegister ? 1 : 'any'}
                                min={isRegister ? 0 : undefined}
                                max={isRegister ? 65535 : undefined}
                                value={draft[key]}
                                disabled={isSaving}
                                onChange={(e) =>
                                    onUpdate(draft.uid, { [key]: Number(e.target.value) })
                                }
                            />
                        </FormField>
                    ))}
                </div>
            )}
        </div>
    );
}

/**
 * Изолированная строка редактирования одного канала с раскрывающимся блоком
 * низкоуровневых параметров регистра и калибровки $y = k \cdot x + b$.
 */
export function ChannelDraftRow({
    draft,
    index,
    isSaving,
    onUpdate,
    onTypeChange,
    onDelete,
}: IChannelDraftRowProps) {
    const [showAdvanced, setShowAdvanced] = useState(Boolean(draft.isNew));

    return (
        <div className={cn(styles.editorChannelRow, draft.hidden && styles.editorChannelHidden)}>
            <ChannelDraftToolbar
                draft={draft}
                index={index}
                isSaving={isSaving}
                showAdvanced={showAdvanced}
                onToggleAdvanced={() => setShowAdvanced((prev) => !prev)}
                onTypeChange={onTypeChange}
                onUpdate={onUpdate}
                onDelete={onDelete}
            />

            <div className={styles.primaryFieldsGrid}>
                <FormField label="ID канала (channel_id) *">
                    <Input
                        type="text"
                        value={draft.channel_id}
                        disabled={isSaving}
                        required
                        placeholder="ai_pressure_1"
                        onChange={(e) => onUpdate(draft.uid, { channel_id: e.target.value })}
                    />
                </FormField>

                <FormField label="Alias (отображаемое имя)">
                    <Input
                        type="text"
                        value={draft.alias}
                        disabled={isSaving}
                        placeholder={draft.name || draft.channel_id}
                        onChange={(e) => onUpdate(draft.uid, { alias: e.target.value })}
                    />
                </FormField>

                <FormField label="Адрес регистра (0..65535) *">
                    <Input
                        type="number"
                        min={0}
                        max={65535}
                        value={draft.address}
                        disabled={isSaving}
                        required
                        onChange={(e) => onUpdate(draft.uid, { address: Number(e.target.value) })}
                    />
                </FormField>

                <FormField label="Ед. измерения (unit)">
                    <Input
                        type="text"
                        value={draft.unit}
                        disabled={isSaving}
                        placeholder={draft.type === 'AI' ? 'bar, °C, mA…' : '—'}
                        onChange={(e) => onUpdate(draft.uid, { unit: e.target.value })}
                    />
                </FormField>
            </div>

            {showAdvanced && (
                <ChannelDraftAdvancedSection
                    draft={draft}
                    isSaving={isSaving}
                    onUpdate={onUpdate}
                />
            )}
        </div>
    );
}

export default memo(ChannelDraftRow);
