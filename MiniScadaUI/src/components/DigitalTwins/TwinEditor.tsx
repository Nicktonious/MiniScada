import { useState } from 'react';
import {
    TWIN_RELATION_LABELS,
    TWIN_TYPE_LABELS,
    type IDigitalTwin,
    type ITwinChannelBinding,
    type ITwinRelation,
} from '../../types/digitalTwin';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import styles from './TwinModal.module.css';

interface KeyValueDraft {
    readonly id: string;
    key: string;
    value: string;
}

interface ChannelBindingDraft {
    readonly id: string;
    role: string;
    device_id: string;
    channel_id: string;
    label: string;
    metaDrafts: KeyValueDraft[];
}

interface RelationDraft {
    readonly id: string;
    relation_type: string;
    target_twin_id: string;
}

export interface TwinEditorProps {
    readonly initialTwin: IDigitalTwin;
    readonly isCreateMode: boolean;
    readonly existingTwinIds: readonly string[];
    readonly devices: readonly IDeviceConfigCompat[];
    readonly onSave: (originalTwinId: string, updatedTwin: IDigitalTwin) => Promise<void> | void;
    readonly onCancel: () => void;
}

let draftUidCounter = 1;
function nextUid(prefix: string): string {
    draftUidCounter += 1;
    return `${prefix}_${Date.now()}_${draftUidCounter}`;
}

export default function TwinEditor({
    initialTwin,
    isCreateMode,
    existingTwinIds,
    devices,
    onSave,
    onCancel,
}: TwinEditorProps) {
    const [twinId, setTwinId] = useState(initialTwin.twin_id);
    const [name, setName] = useState(initialTwin.name);
    const [type, setType] = useState<string>(initialTwin.type || 'equipment');
    const [description, setDescription] = useState(initialTwin.description || '');

    const [propertyDrafts, setPropertyDrafts] = useState<KeyValueDraft[]>(() =>
        Object.entries(initialTwin.properties || {}).map(([key, val]) => ({
            id: nextUid('prop'),
            key,
            value: String(val),
        })),
    );

    const [channelDrafts, setChannelDrafts] = useState<ChannelBindingDraft[]>(() =>
        (initialTwin.channels || []).map((ch) => ({
            id: nextUid('ch'),
            role: ch.role,
            device_id: ch.device_id,
            channel_id: ch.channel_id,
            label: ch.label || '',
            metaDrafts: Object.entries(ch.meta || {}).map(([mk, mv]) => ({
                id: nextUid('meta'),
                key: mk,
                value: String(mv),
            })),
        })),
    );

    const [relationDrafts, setRelationDrafts] = useState<RelationDraft[]>(() =>
        (initialTwin.relations || []).map((rel) => ({
            id: nextUid('rel'),
            relation_type: rel.relation_type,
            target_twin_id: rel.target_twin_id,
        })),
    );

    const [errorText, setErrorText] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    // Управление свойствами двойника (properties)
    const handleAddProperty = () => {
        setPropertyDrafts((prev) => [...prev, { id: nextUid('prop'), key: '', value: '' }]);
    };

    const handleUpdateProperty = (id: string, field: 'key' | 'value', val: string) => {
        setPropertyDrafts((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: val } : p)));
    };

    const handleRemoveProperty = (id: string) => {
        setPropertyDrafts((prev) => prev.filter((p) => p.id !== id));
    };

    // Управление каналами двойника (channels)
    const handleAddChannelBinding = () => {
        const firstDev = devices[0];
        const firstCh = firstDev?.channels?.[0];
        const defaultRole = firstCh?.channel_id || `param_${channelDrafts.length + 1}`;
        const defaultLabel = firstCh?.alias || firstCh?.name || '';

        setChannelDrafts((prev) => [
            ...prev,
            {
                id: nextUid('ch'),
                role: defaultRole,
                device_id: firstDev?.device_id || '',
                channel_id: firstCh?.channel_id || '',
                label: defaultLabel,
                metaDrafts: [{ id: nextUid('meta'), key: 'group', value: 'Основная' }],
            },
        ]);
    };

    const handleDeviceChangeForBinding = (draftId: string, newDeviceId: string) => {
        const dev = devices.find((d) => d.device_id === newDeviceId);
        const firstCh = dev?.channels?.[0];
        setChannelDrafts((prev) =>
            prev.map((ch) => {
                if (ch.id !== draftId) return ch;
                return {
                    ...ch,
                    device_id: newDeviceId,
                    channel_id: firstCh?.channel_id || '',
                    role: ch.role || firstCh?.channel_id || '',
                    label: firstCh?.alias || firstCh?.name || ch.label,
                };
            }),
        );
    };

    const handleChannelChangeForBinding = (
        draftId: string,
        deviceId: string,
        newChannelId: string,
    ) => {
        const dev = devices.find((d) => d.device_id === deviceId);
        const targetCh = dev?.channels?.find((c) => c.channel_id === newChannelId);
        setChannelDrafts((prev) =>
            prev.map((ch) => {
                if (ch.id !== draftId) return ch;
                return {
                    ...ch,
                    channel_id: newChannelId,
                    role: newChannelId,
                    label: targetCh?.alias || targetCh?.name || ch.label,
                };
            }),
        );
    };

    const handleUpdateBindingField = (draftId: string, field: 'role' | 'label', val: string) => {
        setChannelDrafts((prev) =>
            prev.map((ch) => (ch.id === draftId ? { ...ch, [field]: val } : ch)),
        );
    };

    const handleRemoveChannelBinding = (draftId: string) => {
        setChannelDrafts((prev) => prev.filter((ch) => ch.id !== draftId));
    };

    const handleAddChannelMeta = (draftId: string) => {
        setChannelDrafts((prev) =>
            prev.map((ch) =>
                ch.id === draftId
                    ? {
                          ...ch,
                          metaDrafts: [
                              ...ch.metaDrafts,
                              { id: nextUid('meta'), key: '', value: '' },
                          ],
                      }
                    : ch,
            ),
        );
    };

    const handleUpdateChannelMeta = (
        draftId: string,
        metaId: string,
        field: 'key' | 'value',
        val: string,
    ) => {
        setChannelDrafts((prev) =>
            prev.map((ch) =>
                ch.id === draftId
                    ? {
                          ...ch,
                          metaDrafts: ch.metaDrafts.map((m) =>
                              m.id === metaId ? { ...m, [field]: val } : m,
                          ),
                      }
                    : ch,
            ),
        );
    };

    const handleRemoveChannelMeta = (draftId: string, metaId: string) => {
        setChannelDrafts((prev) =>
            prev.map((ch) =>
                ch.id === draftId
                    ? {
                          ...ch,
                          metaDrafts: ch.metaDrafts.filter((m) => m.id !== metaId),
                      }
                    : ch,
            ),
        );
    };

    // Управление связями (relations)
    const handleAddRelation = () => {
        const otherTwinId = existingTwinIds.find((id) => id !== twinId.trim()) || '';
        setRelationDrafts((prev) => [
            ...prev,
            {
                id: nextUid('rel'),
                relation_type: 'feeds_into',
                target_twin_id: otherTwinId,
            },
        ]);
    };

    const handleUpdateRelation = (
        id: string,
        field: 'relation_type' | 'target_twin_id',
        val: string,
    ) => {
        setRelationDrafts((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: val } : r)));
    };

    const handleRemoveRelation = (id: string) => {
        setRelationDrafts((prev) => prev.filter((r) => r.id !== id));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorText(null);

        const cleanedTwinId = twinId.trim();
        const cleanedName = name.trim();

        if (!cleanedTwinId) {
            setErrorText('Укажите уникальный идентификатор двойника (twin_id).');
            return;
        }
        if (!cleanedName) {
            setErrorText('Укажите наименование цифрового двойника.');
            return;
        }

        if (
            isCreateMode &&
            existingTwinIds.some((id) => id.toLowerCase() === cleanedTwinId.toLowerCase())
        ) {
            setErrorText(`Цифровой двойник с идентификатором «${cleanedTwinId}» уже существует.`);
            return;
        }

        const properties: Record<string, string> = {};
        for (const p of propertyDrafts) {
            const k = p.key.trim();
            const v = p.value.trim();
            if (k) {
                properties[k] = v;
            }
        }

        const channels: ITwinChannelBinding[] = [];
        for (let i = 0; i < channelDrafts.length; i += 1) {
            const ch = channelDrafts[i];
            const devId = ch.device_id.trim();
            const chId = ch.channel_id.trim();
            const role = ch.role.trim() || chId || `param_${i + 1}`;
            if (!devId || !chId) {
                setErrorText(`В привязке канала №${i + 1} необходимо выбрать устройство и канал.`);
                return;
            }

            const meta: Record<string, string> = {};
            for (const m of ch.metaDrafts) {
                const mk = m.key.trim();
                const mv = m.value.trim();
                if (mk && mv) {
                    meta[mk] = mv;
                }
            }

            channels.push({
                role,
                device_id: devId,
                channel_id: chId,
                ...(ch.label.trim() ? { label: ch.label.trim() } : {}),
                ...(Object.keys(meta).length > 0 ? { meta } : {}),
            });
        }

        const relations: ITwinRelation[] = [];
        for (const rel of relationDrafts) {
            const rType = rel.relation_type.trim();
            const targetId = rel.target_twin_id.trim();
            if (!rType || !targetId) continue;
            if (targetId === cleanedTwinId) {
                setErrorText('Цифровой двойник не может ссылаться сам на себя в блоке связей.');
                return;
            }
            relations.push({
                relation_type: rType,
                target_twin_id: targetId,
            });
        }

        const updatedTwin: IDigitalTwin = {
            schema_version: '1.0',
            twin_id: cleanedTwinId,
            name: cleanedName,
            type: type.trim() || 'equipment',
            ...(description.trim() ? { description: description.trim() } : {}),
            properties,
            channels,
            relations,
        };

        try {
            setIsSaving(true);
            await onSave(initialTwin.twin_id, updatedTwin);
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
                <div
                    className={styles.errorBanner}
                    role="alert"
                >
                    {errorText}
                </div>
            )}

            {/* 1. Паспортные атрибуты двойника */}
            <section className={styles.editorSection}>
                <h4 className={styles.sectionSubTitle}>1. Паспорт цифрового двойника</h4>
                <div className={styles.formGrid}>
                    <label className={styles.fieldGroup}>
                        <span className={styles.fieldLabel}>ID двойника (twin_id) *</span>
                        <input
                            type="text"
                            className={styles.textInput}
                            value={twinId}
                            onChange={(e) => setTwinId(e.target.value)}
                            placeholder="pump_station_1"
                            required
                        />
                    </label>

                    <label className={styles.fieldGroup}>
                        <span className={styles.fieldLabel}>Наименование *</span>
                        <input
                            type="text"
                            className={styles.textInput}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Насосная станция подачи №1"
                            required
                        />
                    </label>

                    <label className={styles.fieldGroup}>
                        <span className={styles.fieldLabel}>Тип узла</span>
                        <select
                            className={styles.selectInput}
                            value={type}
                            onChange={(e) => setType(e.target.value)}
                        >
                            {Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => (
                                <option
                                    key={key}
                                    value={key}
                                >
                                    {label} ({key})
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                        <span className={styles.fieldLabel}>Описание</span>
                        <input
                            type="text"
                            className={styles.textInput}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Назначение сложного устройства или технологического узла"
                        />
                    </label>
                </div>
            </section>

            {/* 2. Статические свойства (properties) */}
            <section className={styles.editorSection}>
                <div className={styles.sectionHeaderRow}>
                    <h4 className={styles.sectionSubTitle}>
                        2. Метаинформация и паспортные свойства ({propertyDrafts.length})
                    </h4>
                    <button
                        type="button"
                        className={styles.btnSmallAdd}
                        onClick={handleAddProperty}
                    >
                        + Добавить свойство
                    </button>
                </div>

                {propertyDrafts.length === 0 ? (
                    <p className={styles.emptyHint}>
                        Нет статических свойств (например, max_pressure_bar, location).
                    </p>
                ) : (
                    <div className={styles.kvRowsList}>
                        {propertyDrafts.map((prop) => (
                            <div
                                key={prop.id}
                                className={styles.kvRow}
                            >
                                <input
                                    type="text"
                                    className={styles.textInput}
                                    placeholder="Ключ (например, max_pressure_bar)"
                                    value={prop.key}
                                    onChange={(e) =>
                                        handleUpdateProperty(prop.id, 'key', e.target.value)
                                    }
                                />
                                <input
                                    type="text"
                                    className={styles.textInput}
                                    placeholder="Значение (например, 16.0)"
                                    value={prop.value}
                                    onChange={(e) =>
                                        handleUpdateProperty(prop.id, 'value', e.target.value)
                                    }
                                />
                                <button
                                    type="button"
                                    className={styles.btnIconDanger}
                                    onClick={() => handleRemoveProperty(prop.id)}
                                    title="Удалить свойство"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* 3. Группировка существующих каналов и их метаинформация */}
            <section className={styles.editorSection}>
                <div className={styles.sectionHeaderRow}>
                    <h4 className={styles.sectionSubTitle}>
                        3. Сгруппированные каналы и метаданные каналов ({channelDrafts.length})
                    </h4>
                    <button
                        type="button"
                        className={styles.btnSmallAdd}
                        onClick={handleAddChannelBinding}
                    >
                        + Привязать канал
                    </button>
                </div>

                {channelDrafts.length === 0 ? (
                    <p className={styles.emptyHint}>
                        Нажмите «+ Привязать канал», чтобы выбрать существующие каналы из любых
                        источников Modbus и задать для них роль и метаинформацию.
                    </p>
                ) : (
                    <div className={styles.channelDraftsContainer}>
                        {channelDrafts.map((chDraft, index) => {
                            const selectedDevice = devices.find(
                                (d) => d.device_id === chDraft.device_id,
                            );
                            const deviceChannels = selectedDevice?.channels || [];

                            return (
                                <div
                                    key={chDraft.id}
                                    className={styles.channelDraftBox}
                                >
                                    <div className={styles.channelDraftTop}>
                                        <span className={styles.channelDraftIndex}>
                                            Канал #{index + 1}
                                        </span>
                                        <button
                                            type="button"
                                            className={styles.btnRemoveText}
                                            onClick={() => handleRemoveChannelBinding(chDraft.id)}
                                        >
                                            Удалить из двойника
                                        </button>
                                    </div>

                                    <div className={styles.channelDraftGrid}>
                                        <label className={styles.fieldGroup}>
                                            <span className={styles.fieldLabel}>
                                                Источник (device_id)
                                            </span>
                                            <select
                                                className={styles.selectInput}
                                                value={chDraft.device_id}
                                                onChange={(e) =>
                                                    handleDeviceChangeForBinding(
                                                        chDraft.id,
                                                        e.target.value,
                                                    )
                                                }
                                            >
                                                <option value="">— Выберите устройство —</option>
                                                {devices.map((dev) => (
                                                    <option
                                                        key={dev.device_id}
                                                        value={dev.device_id}
                                                    >
                                                        {dev.name} ({dev.device_id})
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <label className={styles.fieldGroup}>
                                            <span className={styles.fieldLabel}>
                                                Канал источника (channel_id)
                                            </span>
                                            <select
                                                className={styles.selectInput}
                                                value={chDraft.channel_id}
                                                onChange={(e) =>
                                                    handleChannelChangeForBinding(
                                                        chDraft.id,
                                                        chDraft.device_id,
                                                        e.target.value,
                                                    )
                                                }
                                            >
                                                <option value="">— Выберите канал —</option>
                                                {deviceChannels.map((c) => (
                                                    <option
                                                        key={c.channel_id}
                                                        value={c.channel_id}
                                                    >
                                                        [{c.type}] {c.alias || c.name} (
                                                        {c.channel_id})
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <label className={styles.fieldGroup}>
                                            <span className={styles.fieldLabel}>
                                                Роль / ключ в двойнике (role)
                                            </span>
                                            <input
                                                type="text"
                                                className={styles.textInput}
                                                value={chDraft.role}
                                                onChange={(e) =>
                                                    handleUpdateBindingField(
                                                        chDraft.id,
                                                        'role',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="discharge_pressure"
                                            />
                                        </label>

                                        <label className={styles.fieldGroup}>
                                            <span className={styles.fieldLabel}>
                                                Отображаемое имя (label)
                                            </span>
                                            <input
                                                type="text"
                                                className={styles.textInput}
                                                value={chDraft.label}
                                                onChange={(e) =>
                                                    handleUpdateBindingField(
                                                        chDraft.id,
                                                        'label',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Давление на выкиде насоса"
                                            />
                                        </label>
                                    </div>

                                    {/* Метаданные конкретного канала внутри двойника */}
                                    <div className={styles.channelMetaEditor}>
                                        <div className={styles.channelMetaHeader}>
                                            <span className={styles.fieldLabel}>
                                                Метаданные канала (группа, уставки, теги):
                                            </span>
                                            <button
                                                type="button"
                                                className={styles.btnMicroAdd}
                                                onClick={() => handleAddChannelMeta(chDraft.id)}
                                            >
                                                + Мета-тег канала
                                            </button>
                                        </div>

                                        {chDraft.metaDrafts.length > 0 && (
                                            <div className={styles.channelMetaList}>
                                                {chDraft.metaDrafts.map((m) => (
                                                    <div
                                                        key={m.id}
                                                        className={styles.channelMetaRow}
                                                    >
                                                        <input
                                                            type="text"
                                                            className={styles.textInputSmall}
                                                            placeholder="Ключ (напр. group)"
                                                            value={m.key}
                                                            onChange={(e) =>
                                                                handleUpdateChannelMeta(
                                                                    chDraft.id,
                                                                    m.id,
                                                                    'key',
                                                                    e.target.value,
                                                                )
                                                            }
                                                        />
                                                        <input
                                                            type="text"
                                                            className={styles.textInputSmall}
                                                            placeholder="Значение (напр. Гидравлика)"
                                                            value={m.value}
                                                            onChange={(e) =>
                                                                handleUpdateChannelMeta(
                                                                    chDraft.id,
                                                                    m.id,
                                                                    'value',
                                                                    e.target.value,
                                                                )
                                                            }
                                                        />
                                                        <button
                                                            type="button"
                                                            className={styles.btnIconDanger}
                                                            onClick={() =>
                                                                handleRemoveChannelMeta(
                                                                    chDraft.id,
                                                                    m.id,
                                                                )
                                                            }
                                                            title="Удалить мета-тег"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* 4. Связи с другими двойниками */}
            <section className={styles.editorSection}>
                <div className={styles.sectionHeaderRow}>
                    <h4 className={styles.sectionSubTitle}>
                        4. Связи с другими двойниками ({relationDrafts.length})
                    </h4>
                    <button
                        type="button"
                        className={styles.btnSmallAdd}
                        onClick={handleAddRelation}
                    >
                        + Добавить связь
                    </button>
                </div>

                {relationDrafts.length === 0 ? (
                    <p className={styles.emptyHint}>Связи между цифровыми двойниками не заданы.</p>
                ) : (
                    <div className={styles.kvRowsList}>
                        {relationDrafts.map((rel) => (
                            <div
                                key={rel.id}
                                className={styles.kvRow}
                            >
                                <select
                                    className={styles.selectInput}
                                    value={rel.relation_type}
                                    onChange={(e) =>
                                        handleUpdateRelation(
                                            rel.id,
                                            'relation_type',
                                            e.target.value,
                                        )
                                    }
                                >
                                    {Object.entries(TWIN_RELATION_LABELS).map(([k, label]) => (
                                        <option
                                            key={k}
                                            value={k}
                                        >
                                            {label}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    list="existing-twins-datalist"
                                    className={styles.textInput}
                                    placeholder="ID целевого двойника (target_twin_id)"
                                    value={rel.target_twin_id}
                                    onChange={(e) =>
                                        handleUpdateRelation(
                                            rel.id,
                                            'target_twin_id',
                                            e.target.value,
                                        )
                                    }
                                />
                                <button
                                    type="button"
                                    className={styles.btnIconDanger}
                                    onClick={() => handleRemoveRelation(rel.id)}
                                    title="Удалить связь"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}
                        <datalist id="existing-twins-datalist">
                            {existingTwinIds
                                .filter((id) => id !== twinId.trim())
                                .map((id) => (
                                    <option
                                        key={id}
                                        value={id}
                                    />
                                ))}
                        </datalist>
                    </div>
                )}
            </section>

            <div className={styles.editorFooter}>
                <button
                    type="button"
                    className={styles.btnOutline}
                    onClick={onCancel}
                    disabled={isSaving}
                >
                    Отмена
                </button>
                <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={isSaving}
                >
                    {isSaving ? 'Сохранение...' : 'Сохранить цифровой двойник'}
                </button>
            </div>
        </form>
    );
}
