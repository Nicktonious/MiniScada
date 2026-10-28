import { memo, useState } from 'react';
import type { ChannelType, RegisterTable } from '../../types';
import { cn } from '../../utils/cn';
import type { IChannelEditDraft } from '../../utils/deviceAdapter';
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

/**
 * Изолированная строка редактирования одного канала с раскрывающимся блоком
 * низкоуровневых параметров регистра и калибровки $y = k \cdot x + b$.
 */
function ChannelDraftRow({
    draft,
    index,
    isSaving,
    onUpdate,
    onTypeChange,
    onDelete,
}: IChannelDraftRowProps) {
    const [showAdvanced, setShowAdvanced] = useState(Boolean(draft.isNew));

    const availableTables: readonly RegisterTable[] =
        draft.type === 'AI'
            ? ['input_registers', 'holding_registers']
            : ['discrete_inputs', 'coils'];

    return (
        <div className={cn(styles.editorChannelRow, draft.hidden && styles.editorChannelHidden)}>
            <div className={styles.editorRowTop}>
                <div className={styles.editorChannelMeta}>
                    <span className={styles.editorIndex}>#{index + 1}</span>
                    <select
                        className={styles.editorTypeSelect}
                        value={draft.type}
                        disabled={isSaving}
                        aria-label={`Тип канала ${draft.channel_id}`}
                        onChange={(e) => onTypeChange(draft.uid, e.target.value as ChannelType)}
                    >
                        <option value="DI">DI (Вход)</option>
                        <option value="DO">DO (Выход)</option>
                        <option value="AI">AI (Аналог.)</option>
                    </select>
                    {draft.isNew && <span className={styles.newBadge}>Новый</span>}

                    <button
                        type="button"
                        className={styles.advancedToggleBtn}
                        onClick={() => setShowAdvanced((prev) => !prev)}
                        aria-expanded={showAdvanced}
                    >
                        {showAdvanced ? '▾ Доп. параметры' : '▸ Доп. параметры'}
                    </button>
                </div>

                <div className={styles.editorRowActions}>
                    <label className={styles.hideToggleLabel}>
                        <input
                            type="checkbox"
                            checked={draft.hidden}
                            disabled={isSaving}
                            onChange={(e) => onUpdate(draft.uid, { hidden: e.target.checked })}
                        />
                        <span>Скрыть</span>
                    </label>

                    <button
                        type="button"
                        className={styles.deleteChannelBtn}
                        disabled={isSaving}
                        title="Удалить этот канал из конфигурации источника"
                        onClick={() => onDelete(draft.uid)}
                    >
                        Удалить
                    </button>
                </div>
            </div>

            <div className={styles.primaryFieldsGrid}>
                <label className={styles.editorField}>
                    <span className={styles.editorFieldLabel}>ID канала (channel_id) *</span>
                    <input
                        type="text"
                        className={styles.editorInput}
                        value={draft.channel_id}
                        disabled={isSaving}
                        required
                        placeholder="ai_pressure_1"
                        onChange={(e) => onUpdate(draft.uid, { channel_id: e.target.value })}
                    />
                </label>

                <label className={styles.editorField}>
                    <span className={styles.editorFieldLabel}>Alias (отображаемое имя)</span>
                    <input
                        type="text"
                        className={styles.editorInput}
                        value={draft.alias}
                        disabled={isSaving}
                        placeholder={draft.name || draft.channel_id}
                        onChange={(e) => onUpdate(draft.uid, { alias: e.target.value })}
                    />
                </label>

                <label className={styles.editorField}>
                    <span className={styles.editorFieldLabel}>Адрес регистра (0..65535) *</span>
                    <input
                        type="number"
                        min={0}
                        max={65535}
                        className={styles.editorInput}
                        value={draft.address}
                        disabled={isSaving}
                        required
                        onChange={(e) => onUpdate(draft.uid, { address: Number(e.target.value) })}
                    />
                </label>

                <label className={styles.editorField}>
                    <span className={styles.editorFieldLabel}>Ед. измерения (unit)</span>
                    <input
                        type="text"
                        className={styles.editorInput}
                        value={draft.unit}
                        disabled={isSaving}
                        placeholder={draft.type === 'AI' ? 'bar, °C, mA…' : '—'}
                        onChange={(e) => onUpdate(draft.uid, { unit: e.target.value })}
                    />
                </label>
            </div>

            {showAdvanced && (
                <div className={styles.advancedSection}>
                    <div className={styles.advancedFieldsGrid}>
                        <label className={styles.editorField}>
                            <span className={styles.editorFieldLabel}>Паспортное имя (name)</span>
                            <input
                                type="text"
                                className={styles.editorInput}
                                value={draft.name}
                                disabled={isSaving}
                                placeholder={draft.channel_id}
                                onChange={(e) => onUpdate(draft.uid, { name: e.target.value })}
                            />
                        </label>

                        <label className={styles.editorField}>
                            <span className={styles.editorFieldLabel}>
                                Таблица регистров Modbus
                            </span>
                            <select
                                className={styles.editorInput}
                                value={draft.table}
                                disabled={isSaving}
                                onChange={(e) =>
                                    onUpdate(draft.uid, {
                                        table: e.target.value as RegisterTable,
                                    })
                                }
                            >
                                {availableTables.map((tbl) => (
                                    <option
                                        key={tbl}
                                        value={tbl}
                                    >
                                        {tbl}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>

                    {draft.type === 'AI' && (
                        <div className={styles.editorAiParamsBox}>
                            {AI_NUMERIC_FIELDS.map(({ key, label, isRegister }) => (
                                <label
                                    key={key}
                                    className={styles.editorField}
                                >
                                    <span className={styles.editorFieldLabel}>{label}</span>
                                    <input
                                        type="number"
                                        step={isRegister ? 1 : 'any'}
                                        min={isRegister ? 0 : undefined}
                                        max={isRegister ? 65535 : undefined}
                                        className={styles.editorInput}
                                        value={draft[key]}
                                        disabled={isSaving}
                                        onChange={(e) =>
                                            onUpdate(draft.uid, { [key]: Number(e.target.value) })
                                        }
                                    />
                                </label>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default memo(ChannelDraftRow);
