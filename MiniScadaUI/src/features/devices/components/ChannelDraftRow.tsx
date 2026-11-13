import { memo } from 'react';
import {
    CHANNEL_TYPE_SHORT_LABELS,
    MODBUS_ADDRESS_MAX,
    MODBUS_ADDRESS_MIN,
    REGISTER_TABLES_BY_CHANNEL_TYPE,
    type ChannelType,
    type RegisterTable,
} from '../../../types';
import { cn } from '../../../utils/cn';
import type { IChannelEditDraft } from '../utils/deviceAdapter';
import { Button, Checkbox, FormField, Input, Select } from '../../../components/ui';
import styles from './DeviceChannelEditor.module.css';

const CHANNEL_TYPE_OPTIONS = Object.entries(CHANNEL_TYPE_SHORT_LABELS).map(([value, label]) => ({
    value,
    label,
}));

export interface IChannelDraftRowProps {
    readonly draft: IChannelEditDraft;
    readonly index: number;
    readonly isSaving: boolean;
    readonly onUpdate: (uid: string, patch: Partial<IChannelEditDraft>) => void;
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

/**
 * Компактная строка редактирования канала Modbus с автоматическим
 * отображением калибровочных коэффициентов для аналоговых каналов (AI).
 */
export function ChannelDraftRow({
    draft,
    index,
    isSaving,
    onUpdate,
    onDelete,
}: IChannelDraftRowProps) {
    const availableTables: readonly RegisterTable[] =
        REGISTER_TABLES_BY_CHANNEL_TYPE[draft.type] || [];

    return (
        <div className={cn(styles.editorChannelRow, draft.hidden && styles.editorChannelHidden)}>
            <div className={styles.editorRowTop}>
                <div className={styles.editorChannelMeta}>
                    <span className={styles.editorIndex}>#{index + 1}</span>
                    <Select
                        className={styles.editorTypeSelect}
                        value={draft.type}
                        disabled={isSaving}
                        aria-label={`Тип канала ${draft.channel_id}`}
                        onChange={(e) =>
                            onUpdate(draft.uid, { type: e.target.value as ChannelType })
                        }
                        options={CHANNEL_TYPE_OPTIONS}
                    />
                    <Select
                        value={draft.table}
                        disabled={isSaving}
                        aria-label={`Таблица регистров ${draft.channel_id}`}
                        onChange={(e) =>
                            onUpdate(draft.uid, { table: e.target.value as RegisterTable })
                        }
                        options={availableTables.map((tbl) => ({
                            value: tbl,
                            label: tbl,
                        }))}
                    />
                    {draft.isNew && <span className={styles.newBadge}>Новый</span>}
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
                        title="Удалить этот канал"
                        onClick={() => onDelete(draft.uid)}
                    >
                        ✕
                    </Button>
                </div>
            </div>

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
                        placeholder={draft.channel_id}
                        onChange={(e) => onUpdate(draft.uid, { alias: e.target.value })}
                    />
                </FormField>

                <FormField label="Адрес регистра *">
                    <Input
                        type="number"
                        min={MODBUS_ADDRESS_MIN}
                        max={MODBUS_ADDRESS_MAX}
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
                                min={isRegister ? MODBUS_ADDRESS_MIN : undefined}
                                max={isRegister ? MODBUS_ADDRESS_MAX : undefined}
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

export default memo(ChannelDraftRow);
