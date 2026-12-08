import { memo, useMemo, useState } from 'react';
import { useDigitalTwinsOverview } from '../hooks/useDigitalTwinsOverview';
import type { IDeviceConfig } from '../../../types';
import { parseDigitalTwinsJsonPayload, type IDigitalTwin } from '../../../types/digitalTwin';
import { OverviewPageLayout } from '../../../components/layout';
import {
    Button,
    EmptyState,
    FilterToolbar,
    JsonImportControl,
    ModalDialog,
    PageHeader,
    SegmentedControl,
    SummaryHUD,
    type ISegmentedOption,
    type ISummaryMetric,
} from '../../../components/ui';
import TwinCard from './TwinCard';
import TwinEditor from './TwinEditor';
import TwinsGraphView from './TwinsGraphView';
import styles from './TwinCard.module.css';

export interface DigitalTwinsOverviewProps {
    readonly className?: string;
}

type TwinViewMode = 'grid' | 'graph';

const VIEW_MODE_OPTIONS: readonly ISegmentedOption<TwinViewMode>[] = [
    { id: 'grid', label: '▦ Карточки' },
    { id: 'graph', label: '☊ Топология графа' },
];

interface ITwinGridSectionProps {
    readonly twins: readonly IDigitalTwin[];
    readonly devicesMap: ReadonlyMap<string, IDeviceConfig>;
    readonly onOpenEdit: (twin: IDigitalTwin) => void;
    readonly onDeleteTwin: (twin: IDigitalTwin) => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
}

function TwinGridSection({
    twins,
    devicesMap,
    onOpenEdit,
    onDeleteTwin,
    onExportTwin,
}: ITwinGridSectionProps) {
    return (
        <section className={styles.twinsGrid}>
            {twins.map((twin) => (
                <TwinCard
                    key={twin.twin_id}
                    twin={twin}
                    devicesMap={devicesMap}
                    onOpenEdit={onOpenEdit}
                    onDeleteTwin={onDeleteTwin}
                    onExportTwin={onExportTwin}
                />
            ))}
        </section>
    );
}

export function DigitalTwinsOverview({ className }: DigitalTwinsOverviewProps = {}) {
    const [viewMode, setViewMode] = useState<TwinViewMode>('grid');

    const {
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
    } = useDigitalTwinsOverview();

    const devicesMap = useMemo(
        () => new Map<string, IDeviceConfig>(devices.map((d) => [d.device_id, d])),
        [devices],
    );

    const summaryMetrics: readonly ISummaryMetric[] = useMemo(
        () => [
            {
                label: 'Всего двойников',
                value: twins.length,
                tone: 'neutral',
            },
            {
                label: 'Привязано каналов',
                value: totalBoundChannels,
                tone: 'accent',
            },
            {
                label: 'Источников в системе',
                value: devices.length,
                tone: 'neutral',
            },
            {
                label: 'Активный фильтр',
                value: filteredTwins.length,
                subValue: `из ${twins.length} показано`,
                tone: hasActiveFilters ? 'accent' : 'neutral',
            },
        ],
        [twins.length, totalBoundChannels, devices.length, filteredTwins.length, hasActiveFilters],
    );

    const headerActions = (
        <div className="flex flex-wrap items-center gap-2">
            <Button
                variant="primary"
                onClick={handleCreateNewTwin}
            >
                + Создать двойник
            </Button>

            <Button
                variant="secondary"
                onClick={handleExportAllTwins}
                disabled={twins.length === 0}
                title="Скачать текущие конфигурации всех двойников в JSON-файл"
            >
                Скачать JSON
            </Button>

            <JsonImportControl
                entityName="цифровых двойников"
                parseFn={parseDigitalTwinsJsonPayload}
                onImport={handleImportTwins}
            />
        </div>
    );

    return (
        <OverviewPageLayout
            className={className}
            header={
                <PageHeader
                    title="Цифровые двойники сложных устройств"
                    subtitle="Агрегация каналов из различных источников Modbus с назначением логических ролей и метаинформации"
                    actions={headerActions}
                />
            }
            summary={<SummaryHUD metrics={summaryMetrics} />}
            filterBar={
                <FilterToolbar
                    search={{
                        value: searchQuery,
                        onChange: setSearchQuery,
                        placeholder: 'Поиск по ID, названию или описанию двойника…',
                        label: 'Поиск двойников',
                    }}
                    descriptors={descriptors}
                    filterValues={filterValues}
                    onFilterChange={setFilterValue}
                    activeFiltersCount={activeFiltersCount}
                    onReset={resetFilters}
                    extraSlot={
                        <SegmentedControl
                            options={VIEW_MODE_OPTIONS}
                            value={viewMode}
                            onChange={(val) => setViewMode(val as TwinViewMode)}
                            ariaLabel="Режим представления двойников"
                        />
                    }
                />
            }
            modals={
                <ModalDialog
                    isOpen={modalMode !== 'closed' && Boolean(activeModalTwin)}
                    title={
                        modalMode === 'create'
                            ? 'Создание цифрового двойника'
                            : 'Редактирование цифрового двойника'
                    }
                    onClose={closeModal}
                >
                    {activeModalTwin && (
                        <TwinEditor
                            initialTwin={activeModalTwin}
                            isCreateMode={modalMode === 'create'}
                            existingTwinIds={existingTwinIds}
                            devices={devices}
                            onSave={handleSaveTwin}
                            onCancel={closeModal}
                        />
                    )}
                </ModalDialog>
            }
        >
            {twins.length === 0 ? (
                <EmptyState
                    title="Цифровые двойники не настроены"
                    description="Двойники позволяют агрегировать физические каналы разных контроллеров в единую виртуальную модель (насос, задвижка, датчик) с унифицированными ролями."
                >
                    <div className="flex gap-3 justify-center">
                        <Button
                            variant="primary"
                            onClick={handleCreateNewTwin}
                        >
                            Создать первого двойника
                        </Button>
                    </div>
                </EmptyState>
            ) : filteredTwins.length === 0 ? (
                <EmptyState
                    title="Нет двойников, соответствующих заданным фильтрам"
                    description="Попробуйте изменить поисковый запрос или сбросить фильтры по типам оборудования."
                />
            ) : viewMode === 'grid' ? (
                <TwinGridSection
                    twins={filteredTwins}
                    devicesMap={devicesMap}
                    onOpenEdit={openEditModal}
                    onDeleteTwin={handleDeleteTwin}
                    onExportTwin={handleExportSingleTwin}
                />
            ) : (
                <TwinsGraphView
                    twins={filteredTwins}
                    onSelectTwin={openEditModal}
                />
            )}
        </OverviewPageLayout>
    );
}

export default memo(DigitalTwinsOverview);
