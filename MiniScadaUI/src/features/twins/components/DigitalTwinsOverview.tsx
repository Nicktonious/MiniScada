import { useState } from 'react';
import { FILTER_ALL } from '../../../constants/filters';
import { useDigitalTwinsOverview } from '../hooks/useDigitalTwinsOverview';
import { useJsonImportToolbar } from '../../../hooks/useJsonImportToolbar';
import { parseDigitalTwinsJsonPayload, TWIN_TYPE_LABELS, type IDigitalTwin } from '../../../types/digitalTwin';
import { OverviewPageLayout } from '../../../components/layout';
import {
    AlertBanner,
    Button,
    Checkbox,
    EmptyState,
    FilterBar,
    JsonFileUploadButton,
    PageHeader,
    SegmentedControl,
    type ISegmentedOption,
} from '../../../components/ui';
import TwinGrid from './TwinGrid';
import TwinModal from './TwinModal';
import TwinsGraphView from './TwinsGraphView';

export interface DigitalTwinsOverviewProps {
    readonly className?: string;
}

type TwinViewMode = 'grid' | 'graph';

const VIEW_MODE_OPTIONS: readonly ISegmentedOption<TwinViewMode>[] = [
    { id: 'grid', label: '▦ Карточки' },
    { id: 'graph', label: '☊ Топология графа' },
];

export function DigitalTwinsOverview({ className }: DigitalTwinsOverviewProps = {}) {
    const [viewMode, setViewMode] = useState<TwinViewMode>('grid');

    const {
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
    } = useDigitalTwinsOverview();

    const {
        replaceModeId,
        replaceOnImport,
        setReplaceOnImport,
        isImporting,
        feedback,
        clearFeedback,
        handleFilesSelected,
    } = useJsonImportToolbar<IDigitalTwin>({
        parseFn: parseDigitalTwinsJsonPayload,
        onSave: async (items, replace) => {
            await handleImportTwins(items, replace);
        },
        entityName: 'цифровых двойников',
    });

    const headerActions = (
        <>
            <Button
                variant="primary"
                onClick={handleCreateNewTwin}
            >
                + Создать двойник
            </Button>

            <JsonFileUploadButton
                variant="ghost"
                title="Импортировать JSON-файлы цифровых двойников"
                disabled={isImporting}
                onBeforeOpen={clearFeedback}
                onFilesSelected={handleFilesSelected}
            >
                Импорт JSON…
            </JsonFileUploadButton>

            <Button
                variant="secondary"
                onClick={handleExportAllTwins}
                disabled={twins.length === 0 || isImporting}
                title="Скачать текущие конфигурации всех двойников в JSON-файл"
            >
                Скачать JSON
            </Button>

            <Checkbox
                id={replaceModeId}
                label="Заменять при импорте"
                checked={replaceOnImport}
                onChange={(e) => setReplaceOnImport(e.target.checked)}
                disabled={isImporting}
            />
        </>
    );

    const banner = feedback ? (
        <AlertBanner
            variant={feedback.type}
            onDismiss={clearFeedback}
        >
            {feedback.message}
        </AlertBanner>
    ) : null;

    return (
        <OverviewPageLayout
            className={className}
            header={
                <PageHeader
                    title="Цифровые двойники сложных устройств"
                    subtitle="Агрегация каналов из различных источников Modbus с назначением логических ролей и метаинформации"
                    stats={[
                        { label: 'Двойников', value: twins.length },
                        { label: 'Сгруппировано каналов', value: totalBoundChannels },
                    ]}
                    actions={headerActions}
                />
            }
            banner={banner}
            filterBar={
                <FilterBar
                    search={{
                        value: searchQuery,
                        onChange: setSearchQuery,
                        placeholder: 'Поиск по названию, twin_id, роли или каналу...',
                        label: 'Поиск по двойникам',
                    }}
                    filters={[
                        {
                            id: 'type',
                            label: 'Тип узла',
                            value: typeFilter,
                            onChange: setTypeFilter,
                            options: [
                                { value: FILTER_ALL, label: 'Все типы узлов' },
                                ...Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => ({
                                    value: key,
                                    label,
                                })),
                            ],
                        },
                    ]}
                    hasActiveFilters={hasActiveFilters}
                    onReset={handleResetFilters}
                    extraControls={
                        <SegmentedControl<TwinViewMode>
                            options={VIEW_MODE_OPTIONS}
                            value={viewMode}
                            onChange={setViewMode}
                            ariaLabel="Режим отображения цифровых двойников"
                        />
                    }
                />
            }
            modals={
                <TwinModal
                    twin={activeModalTwin}
                    isCreateMode={modalMode === 'create'}
                    existingTwinIds={existingTwinIds}
                    devices={devices}
                    onClose={closeModal}
                    onSaveTwin={handleSaveTwin}
                />
            }
        >
            {viewMode === 'graph' ? (
                <TwinsGraphView
                    twins={filteredTwins}
                    searchQuery={searchQuery}
                    typeFilter={typeFilter}
                    onOpenEdit={openEditModal}
                />
            ) : filteredTwins.length === 0 ? (
                <EmptyState
                    title="Цифровые двойники не найдены"
                    description="Создайте новый двойник или импортируйте JSON-конфигурацию."
                />
            ) : (
                <TwinGrid
                    twins={filteredTwins}
                    devices={devices}
                    onOpenEdit={openEditModal}
                    onExportTwin={handleExportSingleTwin}
                    onDeleteTwin={handleDeleteTwin}
                />
            )}
        </OverviewPageLayout>
    );
}

export default DigitalTwinsOverview;
