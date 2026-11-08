import { TWIN_TYPE_LABELS } from '../../types/digitalTwin';
import { useDigitalTwinsOverview } from '../../hooks/useDigitalTwinsOverview';
import { OverviewPageLayout } from '../layout';
import { EmptyState, FilterBar, PageHeader } from '../ui';
import TwinConfigPanel from './TwinConfigPanel';
import TwinGrid from './TwinGrid';
import TwinModal from './TwinModal';

export interface DigitalTwinsOverviewProps {
    readonly className?: string;
}

export function DigitalTwinsOverview({ className }: DigitalTwinsOverviewProps = {}) {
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
        openViewModal,
        openEditModal,
        closeModal,
    } = useDigitalTwinsOverview();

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
                />
            }
            toolbar={
                <TwinConfigPanel
                    twinsCount={twins.length}
                    onImportTwins={handleImportTwins}
                    onExportAllTwins={handleExportAllTwins}
                    onCreateNewTwin={handleCreateNewTwin}
                />
            }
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
                                { value: 'ALL', label: 'Все типы узлов' },
                                ...Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => ({
                                    value: key,
                                    label,
                                })),
                            ],
                        },
                    ]}
                    hasActiveFilters={hasActiveFilters}
                    onReset={handleResetFilters}
                />
            }
            modals={
                <TwinModal
                    twin={activeModalTwin}
                    initialMode={modalMode}
                    existingTwinIds={existingTwinIds}
                    devices={devices}
                    onClose={closeModal}
                    onSaveTwin={handleSaveTwin}
                    onExportTwin={handleExportSingleTwin}
                />
            }
        >
            {filteredTwins.length === 0 ? (
                <EmptyState
                    title="Цифровые двойники не найдены"
                    description="Создайте новый двойник или импортируйте JSON-конфигурацию."
                />
            ) : (
                <TwinGrid
                    twins={filteredTwins}
                    devices={devices}
                    onOpenDetails={openViewModal}
                    onOpenEdit={openEditModal}
                    onExportTwin={handleExportSingleTwin}
                    onDeleteTwin={handleDeleteTwin}
                />
            )}
        </OverviewPageLayout>
    );
}

export default DigitalTwinsOverview;
