import { useCallback, useEffect, useMemo, useState } from 'react';
import { initialDigitalTwins } from '../../data/mockDigitalTwins';
import {
    deleteDigitalTwinOnBackend,
    downloadJsonFile,
    fetchDigitalTwinsFromApi,
    importDigitalTwinsOnBackend,
    upsertDigitalTwinOnBackend,
} from '../../services/digitalTwinService';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../types/digitalTwin';
import { useDevices } from '../../store/useDeviceConfigStore';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import TwinConfigPanel from './TwinConfigPanel';
import TwinModal from './TwinModal';
import TwinTable from './TwinTable';
import styles from './DigitalTwinsOverview.module.css';

export interface DigitalTwinsOverviewProps {
    readonly devices?: readonly IDeviceConfigCompat[];
}

export default function DigitalTwinsOverview({ devices: propDevices }: DigitalTwinsOverviewProps) {
    const storeDevices = useDevices();
    const devices = propDevices ?? storeDevices;
    const [twins, setTwins] = useState<readonly IDigitalTwin[]>(initialDigitalTwins);
    const [searchQuery, setSearchQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState<string>('ALL');

    const [modalTwinId, setModalTwinId] = useState<string | null>(null);
    const [modalMode, setModalMode] = useState<'view' | 'edit' | 'create'>('view');
    const [draftNewTwin, setDraftNewTwin] = useState<IDigitalTwin | null>(null);

    // Загрузка списка цифровых двойников с бэкенда при открытии вкладки
    useEffect(() => {
        let isMounted = true;
        fetchDigitalTwinsFromApi()
            .then((apiTwins) => {
                if (isMounted && apiTwins && apiTwins.length > 0) {
                    setTwins(apiTwins);
                }
            })
            .catch((err) => {
                console.warn(
                    '[DigitalTwinsOverview] Бэкенд недоступен для /api/twins, используем локальный реестр:',
                    err instanceof Error ? err.message : err,
                );
            });
        return () => {
            isMounted = false;
        };
    }, []);

    const handleImportTwins = useCallback(
        async (imported: readonly IDigitalTwin[], replace: boolean) => {
            setTwins((prev) => {
                if (replace) {
                    return [...imported];
                }
                const next = [...prev];
                const indexById = new Map(next.map((t, idx) => [t.twin_id, idx]));
                for (const item of imported) {
                    if (indexById.has(item.twin_id)) {
                        next[indexById.get(item.twin_id)!] = item;
                    } else {
                        indexById.set(item.twin_id, next.length);
                        next.push(item);
                    }
                }
                return next;
            });

            try {
                const serverTwins = await importDigitalTwinsOnBackend(imported, replace);
                if (serverTwins) {
                    setTwins(serverTwins);
                }
            } catch (err) {
                console.warn(
                    '[DigitalTwinsOverview] Не удалось синхронизировать импорт двойников с бэкендом (сохранено локально):',
                    err,
                );
            }
        },
        [],
    );

    const handleSaveTwin = useCallback(
        async (originalTwinId: string, updatedTwin: IDigitalTwin) => {
            setTwins((prev) => {
                const exists = prev.some(
                    (t) => t.twin_id === originalTwinId || t.twin_id === updatedTwin.twin_id,
                );
                if (!exists) {
                    return [...prev, updatedTwin];
                }
                return prev.map((t) =>
                    t.twin_id === originalTwinId || t.twin_id === updatedTwin.twin_id
                        ? updatedTwin
                        : t,
                );
            });
            setModalTwinId(updatedTwin.twin_id);

            try {
                const serverTwins = await upsertDigitalTwinOnBackend(originalTwinId, updatedTwin);
                if (serverTwins) {
                    setTwins(serverTwins);
                }
            } catch (err) {
                console.warn(
                    '[DigitalTwinsOverview] Не удалось сохранить двойник на бэкенде (применено локально):',
                    err,
                );
            }
        },
        [],
    );

    const handleDeleteTwin = useCallback(
        async (twin: IDigitalTwin) => {
            setTwins((prev) => prev.filter((t) => t.twin_id !== twin.twin_id));
            if (modalTwinId === twin.twin_id) {
                setModalTwinId(null);
            }

            try {
                const serverTwins = await deleteDigitalTwinOnBackend(twin.twin_id);
                if (serverTwins) {
                    setTwins(serverTwins);
                }
            } catch (err) {
                console.warn(
                    '[DigitalTwinsOverview] Не удалось удалить двойник на бэкенде (удалено локально):',
                    err,
                );
            }
        },
        [modalTwinId],
    );

    const handleCreateNewTwin = () => {
        const firstDev = devices[0];
        const firstCh = firstDev?.channels?.[0];
        const nextIdx = twins.length + 1;
        const newTwin: IDigitalTwin = {
            schema_version: '1.0',
            twin_id: `twin_unit_${nextIdx}`,
            name: `Технологический узел №${nextIdx}`,
            type: 'equipment',
            description: 'Сложное составное устройство',
            properties: {
                location: 'Цех №1',
            },
            channels:
                firstDev && firstCh
                    ? [
                          {
                              role: firstCh.channel_id,
                              device_id: firstDev.device_id,
                              channel_id: firstCh.channel_id,
                              label: firstCh.alias || firstCh.name,
                              meta: { group: 'Основная' },
                          },
                      ]
                    : [],
            relations: [],
        };
        setDraftNewTwin(newTwin);
        setModalTwinId(null);
        setModalMode('create');
    };

    const handleExportAllTwins = () => {
        downloadJsonFile(twins, 'digital_twins.json');
    };

    const handleExportSingleTwin = (twin: IDigitalTwin) => {
        downloadJsonFile(twin, `${twin.twin_id}.twin.json`);
    };

    const filteredTwins = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return twins.filter((twin) => {
            if (typeFilter !== 'ALL' && twin.type !== typeFilter) {
                return false;
            }
            if (!q) return true;
            const matchesBasic =
                twin.name.toLowerCase().includes(q) ||
                twin.twin_id.toLowerCase().includes(q) ||
                (twin.description && twin.description.toLowerCase().includes(q));
            if (matchesBasic) return true;

            return twin.channels.some(
                (ch) =>
                    ch.role.toLowerCase().includes(q) ||
                    ch.device_id.toLowerCase().includes(q) ||
                    ch.channel_id.toLowerCase().includes(q) ||
                    (ch.label && ch.label.toLowerCase().includes(q)),
            );
        });
    }, [twins, searchQuery, typeFilter]);

    const totalBoundChannels = useMemo(
        () => twins.reduce((acc, t) => acc + t.channels.length, 0),
        [twins],
    );

    const activeModalTwin =
        modalMode === 'create'
            ? draftNewTwin
            : (twins.find((t) => t.twin_id === modalTwinId) ?? null);

    const existingTwinIds = useMemo(() => twins.map((t) => t.twin_id), [twins]);

    return (
        <div className={styles.overviewContainer}>
            <div className={styles.pageHeader}>
                <div className={styles.titleBlock}>
                    <h2 className={styles.pageTitle}>Цифровые двойники сложных устройств</h2>
                    <p className={styles.pageSubtitle}>
                        Агрегация каналов из различных источников Modbus с назначением логических
                        ролей и метаинформации
                    </p>
                </div>

                <div className={styles.summaryBar}>
                    <div className={styles.statBadge}>
                        Двойников: <strong>{twins.length}</strong>
                    </div>
                    <div className={styles.statBadge}>
                        Сгруппировано каналов: <strong>{totalBoundChannels}</strong>
                    </div>
                </div>
            </div>

            <TwinConfigPanel
                twinsCount={twins.length}
                onImportTwins={handleImportTwins}
                onExportAllTwins={handleExportAllTwins}
                onCreateNewTwin={handleCreateNewTwin}
            />

            <section
                className={styles.filterBar}
                aria-label="Фильтрация двойников"
            >
                <input
                    type="search"
                    className={styles.searchInput}
                    placeholder="Поиск по названию, twin_id, роли или каналу..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />

                <select
                    className={styles.selectFilter}
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    aria-label="Фильтр по типу узла"
                >
                    <option value="ALL">Все типы узлов</option>
                    {Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => (
                        <option
                            key={key}
                            value={key}
                        >
                            {label}
                        </option>
                    ))}
                </select>
            </section>

            {filteredTwins.length === 0 ? (
                <div className={styles.emptyState}>
                    Цифровые двойники не найдены. Создайте новый двойник или импортируйте
                    JSON-конфигурацию.
                </div>
            ) : (
                <TwinTable
                    twins={filteredTwins}
                    devices={devices}
                    onOpenDetails={(twin) => {
                        setDraftNewTwin(null);
                        setModalTwinId(twin.twin_id);
                        setModalMode('view');
                    }}
                    onOpenEdit={(twin) => {
                        setDraftNewTwin(null);
                        setModalTwinId(twin.twin_id);
                        setModalMode('edit');
                    }}
                    onExportTwin={handleExportSingleTwin}
                    onDeleteTwin={handleDeleteTwin}
                />
            )}

            <TwinModal
                twin={activeModalTwin}
                initialMode={modalMode}
                existingTwinIds={existingTwinIds}
                devices={devices}
                onClose={() => {
                    setModalTwinId(null);
                    setDraftNewTwin(null);
                }}
                onSaveTwin={handleSaveTwin}
                onExportTwin={handleExportSingleTwin}
            />
        </div>
    );
}
