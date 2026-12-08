import { memo, useCallback, useState, type FormEvent } from 'react';
import {
    CHANNEL_TYPE_SHORT_LABELS,
    MODBUS_ADDRESS_MAX,
    MODBUS_ADDRESS_MIN,
    REGISTER_TABLES_BY_CHANNEL_TYPE,
    type ChannelType,
    type IDeviceConfig,
    type RegisterTable,
} from '../../../types';
import { cn } from '../../../utils/cn';
import {
    applyChannelEditsToDevice,
    createEmptyChannelDraft,
    extractChannelEditDrafts,
    getDefaultTableForChannelType,
    type IChannelEditDraft,
} from '../utils/deviceAdapter';
import {
    AlertBanner,
    Button,
    Checkbox,
    EmptyState,
    FormField,
    Input,
    ModalFooter,
    Select,
} from '../../../components/ui';
import styles from './DeviceChannelEditor.module.css';

export interface UseDeviceChannelDraftsOptions {
    readonly device: IDeviceConfig;
    readonly onSave: (updatedDevice: IDeviceConfig) => Promise<void> | void;
}

export function useDeviceChannelDrafts({ device, onSave }: UseDeviceChannelDraftsOptions) {
    const [drafts, setDrafts] = useState<IChannelEditDraft[]>(() =>
        extractChannelEditDrafts(device),
    );
    const [isSaving, setIsSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const updateChannelDraft = useCallback((uid: string, patch: Partial<IChannelEditDraft>) => {
        setDrafts((prev) =>
            prev.map((item) => {
                if (item.uid !== uid) return item;
                const next = { ...item, ...patch };
                if (patch.type && patch.type !== item.type && !patch.table) {
                    next.table = getDefaultTableForChannelType(patch.type);
                }
                return next;
            }),
        );
    }, []);

    const handleAddChannel = useCallback(() => {
        setErrorMessage('');
        setDrafts((prev) => [...prev, createEmptyChannelDraft(prev, 'AI')]);
    }, []);

    const handleDeleteChannel = useCallback((uid: string) => {
        setErrorMessage('');
        setDrafts((prev) => prev.filter((item) => item.uid !== uid));
    }, []);

    const handleSave = useCallback(async () => {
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
    }, [device, drafts, onSave]);

    return {
        drafts,
        isSaving,
        errorMessage,
        setErrorMessage,
        updateChannelDraft,
        handleAddChannel,
        handleDeleteChannel,
        handleSave,
    };
}

const CHANNEL_TYPE_OPTIONS = Object.entries(CHANNEL_TYPE_SHORT_LABELS).map(([value, label]) => ({
    value,
    label,
}));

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

interface IAiChannelRangeFieldsProps {
    readonly draft: IChannelEditDraft;
    readonly isSaving: boolean;
    readonly onUpdate: (uid: string, patch: Partial<IChannelEditDraft>) => void;
}

/**
 * Подкомпонент настройки калибровочных коэффициентов и физического диапазона
 * аналогового канала (AI).
 */
function AiChannelRangeFields({
    draft,
    isSaving,
    onUpdate,
}: IAiChannelRangeFieldsProps) {
    return (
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
    );
}

interface IChannelDraftRowProps {
    readonly draft: IChannelEditDraft;
    readonly index: number;
    readonly isSaving: boolean;
    readonly onUpdate: (uid: string, patch: Partial<IChannelEditDraft>) => void;
    readonly onDelete: (uid: string) => void;
}

/**
 * Строка редактирования канала Modbus.
 */
function ChannelDraftRow({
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
                <AiChannelRangeFields
                    draft={draft}
                    isSaving={isSaving}
                    onUpdate={onUpdate}
                />
            )}
        </div>
    );
}

export interface IDeviceChannelEditorProps {
    /** Исходная конфигурация устройства */
    readonly device: IDeviceConfig;
    /** Колбэк сохранения обновленной конфигурации устройства через REST API */
    readonly onSave: (updatedDevice: IDeviceConfig) => Promise<void> | void;
    /** Колбэк отмены режима редактирования */
    readonly onCancel: () => void;
}

/**
 * Форма полной конфигурации каналов внутри карточки устройства (`DeviceCard`).
 */
export function DeviceChannelEditor({
    device,
    onSave,
    onCancel,
}: IDeviceChannelEditorProps) {
    const {
        drafts,
        isSaving,
        errorMessage,
        setErrorMessage,
        updateChannelDraft,
        handleAddChannel,
        handleDeleteChannel,
        handleSave,
    } = useDeviceChannelDrafts({ device, onSave });

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        await handleSave();
    };

    return (
        <form
            className={styles.editorForm}
            onSubmit={handleSubmit}
        >
            <div className={styles.editorHeader}>
                <span className={styles.groupTitle}>Конфигурация каналов ({drafts.length})</span>

                <Button
                    variant="ghost"
                    size="sm"
                    disabled={isSaving}
                    onClick={handleAddChannel}
                >
                    + Добавить канал
                </Button>
            </div>

            {errorMessage && (
                <AlertBanner
                    variant="error"
                    onDismiss={() => setErrorMessage('')}
                >
                    {errorMessage}
                </AlertBanner>
            )}

            {drafts.length > 0 ? (
                <div className={styles.editorList}>
                    {drafts.map((ch, idx) => (
                        <ChannelDraftRow
                            key={ch.uid}
                            draft={ch}
                            index={idx}
                            isSaving={isSaving}
                            onUpdate={updateChannelDraft}
                            onDelete={handleDeleteChannel}
                        />
                    ))}
                </div>
            ) : (
                <EmptyState
                    compact
                    title="Список каналов пуст. Нажмите «+ Добавить канал», чтобы сконфигурировать каналы источника."
                />
            )}

            <ModalFooter
                onCancel={onCancel}
                isSubmitting={isSaving}
                submitLabel="Сохранить конфигурацию"
            />
        </form>
    );
}

export default memo(DeviceChannelEditor);
