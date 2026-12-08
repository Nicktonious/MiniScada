import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDevices } from '../../../store/useDeviceConfigStore';
import { useTwinConfigStore } from '../../../store/useTwinConfigStore';
import type { IDeviceConfig } from '../../../types';
import {
    DEFAULT_TWIN_TYPE,
    type IDigitalTwin,
} from '../../../types/digitalTwin';
import { downloadJsonFile } from '../../../utils/fileDownloader';
import { useFilterEngine } from '../../../utils/filtering';
import { createTwinFilterEngine } from '../utils/twinFilterEngine';

/**
 * Фабричная функция для создания черновика нового цифрового двойника по стандарту DTDL v2.0.
 */
export function createDefaultTwinDraft(
    existingTwinsCount: number,
    firstDev?: IDeviceConfig,
): IDigitalTwin {
    const firstCh = firstDev?.channels?.[0];
    const nextIdx = existingTwinsCount + 1;
    return {
        schema_version: '2.0',
        twin_id: `twin_unit_${nextIdx}`,
        name: `Технологический узел №${nextIdx}`,
        dtdl_model_id: `dtmi:miniscada:models:${DEFAULT_TWIN_TYPE};2`,
        type: DEFAULT_TWIN_TYPE,
        description: 'Сложное составное устройство',
        properties: {
            desired: {
                location: { value: 'Цех №1', schema: 'string' },
            },
            reported: {
                location: { value: 'Цех №1', schema: 'string' },
            },
        },
        telemetry:
            firstDev && firstCh
                ? [
                      {
                          name: firstCh.channel_id,
                          label: firstCh.alias || firstCh.name,
                          schema: firstCh.channel_id.startsWith('di_') ? 'boolean' : 'double',
                          binding: {
                              device_id: firstDev.device_id,
                              channel_id: firstCh.channel_id,
                          },
                      },
                  ]
                : [],
        components: {},
        relationships: [],
    };
}

export function useDigitalTwinsOverview() {
    const devices: readonly IDeviceConfig[] = useDevices();

    const twins = useTwinConfigStore((state) => state.twins);
    const fetchTwins = useTwinConfigStore((state) => state.fetchTwins);
    const importTwins = useTwinConfigStore((state) => state.importTwins);
    const upsertTwin = useTwinConfigStore((state) => state.upsertTwin);
    const deleteTwinStore = useTwinConfigStore((state) => state.deleteTwin);

    // ООП-движок фильтрации двойников
    const twinEngine = useMemo(() => createTwinFilterEngine(), []);
    const {
        filteredItems: filteredTwins,
        searchQuery,
        setSearchQuery,
        filterValues,
        setFilterValue,
        resetFilters,
        descriptors,
        activeFiltersCount,
        hasActiveFilters,
    } = useFilterEngine({
        engine: twinEngine,
        items: twins,
    });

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

    const totalBoundChannels = useMemo(
        () => twins.reduce((acc, t) => acc + (t.telemetry?.length ?? 0), 0),
        [twins],
    );

    const activeModalTwin =
        modalMode === 'create'
            ? draftNewTwin
            : (twins.find((t) => t.twin_id === modalTwinId) ?? null);

    const existingTwinIds = useMemo(() => twins.map((t) => t.twin_id), [twins]);

    return {
        devices,
        twins,
        searchQuery,
        setSearchQuery,
        filterValues,
        setFilterValue,
        resetFilters,
        descriptors,
        activeFiltersCount,
        hasActiveFilters,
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
