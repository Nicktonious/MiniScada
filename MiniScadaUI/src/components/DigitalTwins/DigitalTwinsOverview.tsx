import { useCallback, useEffect, useMemo, useState } from 'react';
import { downloadJsonFile } from '../../services/digitalTwinService';
import { useDevices } from '../../store/useDeviceConfigStore';
import { useTwinConfigStore } from '../../store/useTwinConfigStore';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../types/digitalTwin';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import { EmptyState, PageHeader } from '../ui';
import TwinConfigPanel from './TwinConfigPanel';
import TwinModal from './TwinModal';
import TwinGrid from './TwinGrid';
import styles from './DigitalTwinsOverview.module.css';

export interface DigitalTwinsOverviewProps {
    readonly devices?: readonly IDeviceConfigCompat[];
}

export default function DigitalTwinsOverview({ devices: propDevices }: DigitalTwinsOverviewProps) {
    const storeDevices = useDevices();
    const devices = propDevices ?? storeDevices;

    const twins = useTwinConfigStore((state) => state.twins);
    const fetchTwins = useTwinConfigStore((state) => state.fetchTwins);
    const importTwins = useTwinConfigStore((state) => state.importTwins);
    const upsertTwin = useTwinConfigStore((state) => state.upsertTwin);
    const deleteTwinStore = useTwinConfigStore((state) => state.deleteTwin);

    const [searchQuery, setSearchQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState<string>('ALL');

    const [modalTwinId, setModalTwinId] = useState<string | null>(null);
    const [modalMode, setModalMode] = useState<'view' | 'edit' | 'create'>('view');
    const [draftNewTwin, setDraftNewTwin] = useState<IDigitalTwin | null>(null);

    useEffect(() => {
        void fetchTwins();
    }, [fetchTwins]);

    const handleImportTwins = useCallback(
        async (imported: readonly IDigitalTwin[], replace: boolean) => {
            await importTwins(imported, replace);
        },
        [importTwins],
    );

    const handleSaveTwin = useCallback(
        async (originalTwinId: string, updatedTwin: IDigitalTwin) => {
            await upsertTwin(originalTwinId, updatedTwin);
            setModalTwinId(updatedTwin.twin_id);
        },
        [upsertTwin],
    );

    const handleDeleteTwin = useCallback(
        async (twin: IDigitalTwin) => {
            await deleteTwinStore(twin.twin_id);
            if (modalTwinId === twin.twin_id) {
                setModalTwinId(null);
            }
        },
        [deleteTwinStore, modalTwinId],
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
            <PageHeader
                title="Цифровые двойники сложных устройств"
                subtitle="Агрегация каналов из различных источников Modbus с назначением логических ролей и метаинформации"
                stats={[
                    { label: 'Двойников', value: twins.length },
                    { label: 'Сгруппировано каналов', value: totalBoundChannels },
                ]}
            />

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
                <EmptyState
                    title="Цифровые двойники не найдены"
                    description="Создайте новый двойник или импортируйте JSON-конфигурацию."
                />
            ) : (
                <TwinGrid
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
