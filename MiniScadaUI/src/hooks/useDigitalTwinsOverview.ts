import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDevices } from '../store/useDeviceConfigStore';
import { useTwinConfigStore } from '../store/useTwinConfigStore';
import type { IDeviceConfig } from '../types';
import type { IDigitalTwin } from '../types/digitalTwin';
import { downloadJsonFile } from '../utils/fileDownloader';
import { createDefaultTwinDraft } from '../utils/twinDefaults';

export function useDigitalTwinsOverview() {
    const devices: readonly IDeviceConfig[] = useDevices();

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

    const handleCreateNewTwin = useCallback(() => {
        const newTwin = createDefaultTwinDraft(twins.length, devices[0]);
        setDraftNewTwin(newTwin);
        setModalTwinId(null);
        setModalMode('create');
    }, [devices, twins.length]);

    const handleExportAllTwins = useCallback(() => {
        downloadJsonFile(twins, 'digital_twins.json');
    }, [twins]);

    const handleExportSingleTwin = useCallback((twin: IDigitalTwin) => {
        downloadJsonFile(twin, `${twin.twin_id}.twin.json`);
    }, []);

    const openViewModal = useCallback((twin: IDigitalTwin) => {
        setDraftNewTwin(null);
        setModalTwinId(twin.twin_id);
        setModalMode('view');
    }, []);

    const openEditModal = useCallback((twin: IDigitalTwin) => {
        setDraftNewTwin(null);
        setModalTwinId(twin.twin_id);
        setModalMode('edit');
    }, []);

    const closeModal = useCallback(() => {
        setModalTwinId(null);
        setDraftNewTwin(null);
    }, []);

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

    const hasActiveFilters = searchQuery.trim() !== '' || typeFilter !== 'ALL';

    const handleResetFilters = useCallback(() => {
        setSearchQuery('');
        setTypeFilter('ALL');
    }, []);

    return {
        devices,
        twins,
        searchQuery,
        setSearchQuery,
        typeFilter,
        setTypeFilter,
        hasActiveFilters,
        handleResetFilters,
        filteredTwins,
        totalBoundChannels,
        modalMode,
        activeModalTwin,
        existingTwinIds,
        handleImportTwins,
        handleSaveTwin,
        handleDeleteTwin,
        handleCreateNewTwin,
        handleExportAllTwins,
        handleExportSingleTwin,
        openViewModal,
        openEditModal,
        closeModal,
    };
}
