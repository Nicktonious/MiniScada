import { useCallback, useEffect, useMemo, useState } from 'react';
import { FILTER_ALL } from '../../../constants/filters';
import { useDevices } from '../../../store/useDeviceConfigStore';
import { useTwinConfigStore } from '../../../store/useTwinConfigStore';
import type { IDeviceConfig } from '../../../types';
import type { IDigitalTwin } from '../../../types/digitalTwin';
import { downloadJsonFile } from '../../../utils/fileDownloader';
import { createDefaultTwinDraft } from '../utils/twinDefaults';

export function useDigitalTwinsOverview() {
    const devices: readonly IDeviceConfig[] = useDevices();

    const twins = useTwinConfigStore((state) => state.twins);
    const fetchTwins = useTwinConfigStore((state) => state.fetchTwins);
    const importTwins = useTwinConfigStore((state) => state.importTwins);
    const upsertTwin = useTwinConfigStore((state) => state.upsertTwin);
    const deleteTwinStore = useTwinConfigStore((state) => state.deleteTwin);

    const [searchQuery, setSearchQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState<string>(FILTER_ALL);

    const [modalTwinId, setModalTwinId] = useState<string | null>(null);
    const [modalMode, setModalMode] = useState<'edit' | 'create' | null>(null);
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

    const closeModal = useCallback(() => {
        setModalTwinId(null);
        setDraftNewTwin(null);
        setModalMode(null);
    }, []);

    const handleSaveTwin = useCallback(
        async (originalTwinId: string, updatedTwin: IDigitalTwin) => {
            await upsertTwin(originalTwinId, updatedTwin);
            closeModal();
        },
        [closeModal, upsertTwin],
    );

    const handleDeleteTwin = useCallback(
        async (twin: IDigitalTwin) => {
            await deleteTwinStore(twin.twin_id);
            if (modalTwinId === twin.twin_id) {
                closeModal();
            }
        },
        [closeModal, deleteTwinStore, modalTwinId],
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

    const openEditModal = useCallback((twin: IDigitalTwin) => {
        setDraftNewTwin(null);
        setModalTwinId(twin.twin_id);
        setModalMode('edit');
    }, []);

    const filteredTwins = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return twins.filter((twin) => {
            if (typeFilter !== FILTER_ALL && twin.type !== typeFilter) {
                return false;
            }
            if (!q) return true;
            const matchesBasic =
                twin.name.toLowerCase().includes(q) ||
                twin.twin_id.toLowerCase().includes(q) ||
                (twin.dtdl_model_id && twin.dtdl_model_id.toLowerCase().includes(q)) ||
                (twin.description && twin.description.toLowerCase().includes(q));
            if (matchesBasic) return true;

            return (twin.telemetry || []).some(
                (t) =>
                    t.name.toLowerCase().includes(q) ||
                    t.binding.device_id.toLowerCase().includes(q) ||
                    t.binding.channel_id.toLowerCase().includes(q) ||
                    (t.label && t.label.toLowerCase().includes(q)),
            );
        });
    }, [twins, searchQuery, typeFilter]);

    const totalBoundChannels = useMemo(
        () => twins.reduce((acc, t) => acc + (t.telemetry?.length ?? 0), 0),
        [twins],
    );

    const activeModalTwin =
        modalMode === 'create'
            ? draftNewTwin
            : (twins.find((t) => t.twin_id === modalTwinId) ?? null);

    const existingTwinIds = useMemo(() => twins.map((t) => t.twin_id), [twins]);

    const hasActiveFilters = searchQuery.trim() !== '' || typeFilter !== FILTER_ALL;

    const handleResetFilters = useCallback(() => {
        setSearchQuery('');
        setTypeFilter(FILTER_ALL);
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
        openEditModal,
        closeModal,
    };
}
