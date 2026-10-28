import { useState, type FormEvent } from 'react';
import type { ChannelType, RegisterTable } from '../../types';
import { cn } from '../../utils/cn';
import {
    applyChannelEditsToDevice,
    createEmptyChannelDraft,
    extractChannelEditDrafts,
    getDefaultTableForChannelType,
    type IChannelEditDraft,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import styles from './DeviceCard.module.css';

export interface IDeviceChannelEditorProps {
    /** Исходная конфигурация устройства */
    readonly device: IDeviceConfigCompat;
    /** Колбэк сохранения обновленной конфигурации устройства через REST API */
    readonly onSave: (updatedDevice: IDeviceConfigCompat) => Promise<void> | void;
    /** Колбэк отмены режима редактирования */
    readonly onCancel: () => void;
}

const CHANNEL_TYPES: readonly {
    readonly value: ChannelType;
    readonly label: string;
}[] = [
    { value: 'DI', label: 'DI (Дискретный вход)' },
    { value: 'DO', label: 'DO (Дискретный выход)' },
    { value: 'AI', label: 'AI (Аналоговый вход)' },
];

/**
 * Форма полной конфигурации каналов внутри карточки устройства (`DeviceCard`).
 * Позволяет добавлять и удалять каналы, задавать тип канала (`DI` / `DO` / `AI`),
 * таблицу регистров Modbus, адрес, имя, `alias`, единицы измерения (`unit`),
 * физический диапазон и коэффициенты масштабирования $y = k \cdot x + b$, а также скрывать каналы.
 */
export default function DeviceChannelEditor({
    device,
    onSave,
    onCancel,
}: IDeviceChannelEditorProps) {
    const [drafts, setDrafts] = useState<IChannelEditDraft[]>(() =>
        extractChannelEditDrafts(device),
    );
    const [newChannelType, setNewChannelType] = useState<ChannelType>('AI');
    const [isSaving, setIsSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const updateChannelDraft = (uid: string, patch: Partial<IChannelEditDraft>) => {
        setDrafts((prev) => prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item)));
    };

    const handleChannelTypeChange = (uid: string, nextType: ChannelType) => {
        setDrafts((prev) =>
            prev.map((item) => {
                if (item.uid !== uid) return item;
                return {
                    ...item,
                    type: nextType,
                    table: getDefaultTableForChannelType(nextType),
                };
            }),
        );
    };

    const handleAddChannel = () => {
        setErrorMessage('');
        setDrafts((prev) => [...prev, createEmptyChannelDraft(prev, newChannelType)]);
    };

    const handleDeleteChannel = (uid: string) => {
        setErrorMessage('');
        setDrafts((prev) => prev.filter((item) => item.uid !== uid));
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setErrorMessage('');
        setIsSaving(true);

        try {
            const updatedDevice = applyChannelEditsToDevice(device, drafts);
            await onSave(updatedDevice);
        } catch (err) {
            setErrorMessage(
                err instanceof Error ? err.message : 'Не удалось сохранить конфигурацию каналов',
            );
            setIsSaving(false);
        }
    };

    return (
        <form
            className={styles.editorForm}
            onSubmit={handleSubmit}
        >
            {/* Панель управления списком каналов: счетчик и добавление нового канала */}
            <div className={styles.editorHeader}>
                <span className={styles.groupTitle}>Конфигурация каналов ({drafts.length})</span>

                <div className={styles.addChannelBar}>
                    <select
                        className={styles.editorSelectCompact}
                        value={newChannelType}
                        disabled={isSaving}
                        aria-label="Тип добавляемого канала"
                        onChange={(e) => setNewChannelType(e.target.value as ChannelType)}
                    >
                        {CHANNEL_TYPES.map((opt) => (
                            <option
                                key={opt.value}
                                value={opt.value}
                            >
                                {opt.label}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        className={styles.addChannelBtn}
                        disabled={isSaving}
                        onClick={handleAddChannel}
                    >
                        + Добавить канал
                    </button>
                </div>
            </div>

            {errorMessage && (
                <div
                    className={styles.editorError}
                    role="alert"
                >
                    {errorMessage}
                </div>
            )}

            {drafts.length > 0 ? (
                <div className={styles.editorList}>
                    {drafts.map((ch, idx) => {
                        const availableTables: readonly RegisterTable[] =
                            ch.type === 'AI'
                                ? ['input_registers', 'holding_registers']
                                : ['discrete_inputs', 'coils'];

                        return (
                            <div
                                key={ch.uid}
                                className={cn(
                                    styles.editorChannelRow,
                                    ch.hidden && styles.editorChannelHidden,
                                )}
                            >
                                {/* Верхняя полоса карточки канала: №, выбор типа, скрытие и удаление */}
                                <div className={styles.editorRowTop}>
                                    <div className={styles.editorChannelMeta}>
                                        <span className={styles.editorIndex}>#{idx + 1}</span>
                                        <select
                                            className={styles.editorTypeSelect}
                                            value={ch.type}
                                            disabled={isSaving}
                                            aria-label={`Тип канала ${ch.channel_id}`}
                                            onChange={(e) =>
                                                handleChannelTypeChange(
                                                    ch.uid,
                                                    e.target.value as ChannelType,
                                                )
                                            }
                                        >
                                            <option value="DI">DI (Вход)</option>
                                            <option value="DO">DO (Выход)</option>
                                            <option value="AI">AI (Аналог.)</option>
                                        </select>
                                        {ch.isNew && <span className={styles.newBadge}>Новый</span>}
                                    </div>

                                    <div className={styles.editorRowActions}>
                                        <label className={styles.hideToggleLabel}>
                                            <input
                                                type="checkbox"
                                                checked={ch.hidden}
                                                disabled={isSaving}
                                                onChange={(e) =>
                                                    updateChannelDraft(ch.uid, {
                                                        hidden: e.target.checked,
                                                    })
                                                }
                                            />
                                            <span>Скрыть</span>
                                        </label>

                                        <button
                                            type="button"
                                            className={styles.deleteChannelBtn}
                                            disabled={isSaving}
                                            title="Удалить этот канал из конфигурации источника"
                                            onClick={() => handleDeleteChannel(ch.uid)}
                                        >
                                            Удалить
                                        </button>
                                    </div>
                                </div>

                                {/* Ряд 1: Идентификатор, Паспортное название, Alias */}
                                <div className={styles.editorFieldsGrid3}>
                                    <label className={styles.editorField}>
                                        <span className={styles.editorFieldLabel}>
                                            ID канала (channel_id) *
                                        </span>
                                        <input
                                            type="text"
                                            className={styles.editorInput}
                                            value={ch.channel_id}
                                            disabled={isSaving}
                                            required
                                            placeholder="например, ai_pressure_1"
                                            onChange={(e) =>
                                                updateChannelDraft(ch.uid, {
                                                    channel_id: e.target.value,
                                                })
                                            }
                                        />
                                    </label>

                                    <label className={styles.editorField}>
                                        <span className={styles.editorFieldLabel}>
                                            Название (name)
                                        </span>
                                        <input
                                            type="text"
                                            className={styles.editorInput}
                                            value={ch.name}
                                            disabled={isSaving}
                                            placeholder={ch.channel_id}
                                            onChange={(e) =>
                                                updateChannelDraft(ch.uid, {
                                                    name: e.target.value,
                                                })
                                            }
                                        />
                                    </label>

                                    <label className={styles.editorField}>
                                        <span className={styles.editorFieldLabel}>
                                            Alias (псевдоним в UI)
                                        </span>
                                        <input
                                            type="text"
                                            className={styles.editorInput}
                                            value={ch.alias}
                                            disabled={isSaving}
                                            placeholder={ch.name || ch.channel_id}
                                            onChange={(e) =>
                                                updateChannelDraft(ch.uid, {
                                                    alias: e.target.value,
                                                })
                                            }
                                        />
                                    </label>
                                </div>

                                {/* Ряд 2: Таблица Modbus, Адрес регистра, Единицы измерения */}
                                <div className={styles.editorFieldsGrid3}>
                                    <label className={styles.editorField}>
                                        <span className={styles.editorFieldLabel}>
                                            Таблица регистров Modbus
                                        </span>
                                        <select
                                            className={styles.editorInput}
                                            value={ch.table}
                                            disabled={isSaving}
                                            onChange={(e) =>
                                                updateChannelDraft(ch.uid, {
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

                                    <label className={styles.editorField}>
                                        <span className={styles.editorFieldLabel}>
                                            Адрес регистра (0..65535) *
                                        </span>
                                        <input
                                            type="number"
                                            min={0}
                                            max={65535}
                                            className={styles.editorInput}
                                            value={ch.address}
                                            disabled={isSaving}
                                            required
                                            onChange={(e) =>
                                                updateChannelDraft(ch.uid, {
                                                    address: Number(e.target.value),
                                                })
                                            }
                                        />
                                    </label>

                                    <label className={styles.editorField}>
                                        <span className={styles.editorFieldLabel}>
                                            Ед. измерения (unit)
                                        </span>
                                        <input
                                            type="text"
                                            className={styles.editorInput}
                                            value={ch.unit}
                                            disabled={isSaving}
                                            placeholder={ch.type === 'AI' ? 'bar, °C, mA…' : '—'}
                                            onChange={(e) =>
                                                updateChannelDraft(ch.uid, {
                                                    unit: e.target.value,
                                                })
                                            }
                                        />
                                    </label>
                                </div>

                                {/* Ряд 3 (только для AI): Физическая шкала и коэффициенты калибровки y = k*x + b */}
                                {ch.type === 'AI' && (
                                    <div className={styles.editorAiParamsBox}>
                                        <label className={styles.editorField}>
                                            <span className={styles.editorFieldLabel}>
                                                Мин. физ. (min)
                                            </span>
                                            <input
                                                type="number"
                                                step="any"
                                                className={styles.editorInput}
                                                value={ch.min_val}
                                                disabled={isSaving}
                                                onChange={(e) =>
                                                    updateChannelDraft(ch.uid, {
                                                        min_val: Number(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>

                                        <label className={styles.editorField}>
                                            <span className={styles.editorFieldLabel}>
                                                Макс. физ. (max)
                                            </span>
                                            <input
                                                type="number"
                                                step="any"
                                                className={styles.editorInput}
                                                value={ch.max_val}
                                                disabled={isSaving}
                                                onChange={(e) =>
                                                    updateChannelDraft(ch.uid, {
                                                        max_val: Number(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>

                                        <label className={styles.editorField}>
                                            <span className={styles.editorFieldLabel}>
                                                Регистр k (HR)
                                            </span>
                                            <input
                                                type="number"
                                                min={0}
                                                max={65535}
                                                className={styles.editorInput}
                                                value={ch.k_address}
                                                disabled={isSaving}
                                                onChange={(e) =>
                                                    updateChannelDraft(ch.uid, {
                                                        k_address: Number(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>

                                        <label className={styles.editorField}>
                                            <span className={styles.editorFieldLabel}>
                                                k (по умолч.)
                                            </span>
                                            <input
                                                type="number"
                                                step="any"
                                                className={styles.editorInput}
                                                value={ch.k_default}
                                                disabled={isSaving}
                                                onChange={(e) =>
                                                    updateChannelDraft(ch.uid, {
                                                        k_default: Number(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>

                                        <label className={styles.editorField}>
                                            <span className={styles.editorFieldLabel}>
                                                Регистр b (HR)
                                            </span>
                                            <input
                                                type="number"
                                                min={0}
                                                max={65535}
                                                className={styles.editorInput}
                                                value={ch.b_address}
                                                disabled={isSaving}
                                                onChange={(e) =>
                                                    updateChannelDraft(ch.uid, {
                                                        b_address: Number(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>

                                        <label className={styles.editorField}>
                                            <span className={styles.editorFieldLabel}>
                                                b (по умолч.)
                                            </span>
                                            <input
                                                type="number"
                                                step="any"
                                                className={styles.editorInput}
                                                value={ch.b_default}
                                                disabled={isSaving}
                                                onChange={(e) =>
                                                    updateChannelDraft(ch.uid, {
                                                        b_default: Number(e.target.value),
                                                    })
                                                }
                                            />
                                        </label>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className={styles.emptyHint}>
                    Список каналов пуст. Нажмите «+ Добавить канал», чтобы сконфигурировать каналы
                    источника.
                </div>
            )}

            <div className={styles.editorActions}>
                <button
                    type="button"
                    className={styles.editorCancelBtn}
                    disabled={isSaving}
                    onClick={onCancel}
                >
                    Отмена
                </button>
                <button
                    type="submit"
                    className={styles.editorSaveBtn}
                    disabled={isSaving}
                >
                    {isSaving ? 'Сохранение…' : 'Сохранить конфигурацию'}
                </button>
            </div>
        </form>
    );
}
