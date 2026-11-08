import { useTwinStatus, type ITwinTelemetrySummary } from '../../hooks/useTwinStatus';
import type { IDeviceConfig } from '../../types';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../types/digitalTwin';
import { getTwinBindingDisplayName } from '../../utils/channelUtils';
import { pluralizeRu } from '../../utils/pluralize';
import { KebabMenu, StatusBadge, type IKebabMenuItem, type StatusBadgeVariant } from '../ui';
import { TwinChannelValue } from './TwinChannelValue';
import styles from './TwinCard.module.css';

const PREVIEW_CHANNELS_LIMIT = 3;

function resolveTwinStatusBadge(summary: ITwinTelemetrySummary): {
    variant: StatusBadgeVariant;
    label: string;
} {
    if (summary.total === 0) {
        return { variant: 'disabled', label: 'Нет каналов' };
    }
    if (summary.onlineCount === summary.total) {
        return { variant: 'online', label: 'Online' };
    }
    if (summary.onlineCount > 0) {
        return { variant: 'warning', label: `Частично ${summary.onlineCount}/${summary.total}` };
    }
    return { variant: 'offline', label: 'Offline' };
}

export interface TwinCardProps {
    readonly twin: IDigitalTwin;
    readonly devicesMap: ReadonlyMap<string, IDeviceConfig>;
    readonly onOpenDetails: (twin: IDigitalTwin) => void;
    readonly onOpenEdit: (twin: IDigitalTwin) => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
    readonly onDeleteTwin: (twin: IDigitalTwin) => void;
}

/**
 * Компактная карточка цифрового двойника для сетки: название, тип, живые значения
 * первых каналов, агрегированный статус и действия в меню.
 */
export default function TwinCard({
    twin,
    devicesMap,
    onOpenDetails,
    onOpenEdit,
    onExportTwin,
    onDeleteTwin,
}: TwinCardProps) {
    const statusSummary = useTwinStatus(twin, devicesMap);
    const statusBadge = resolveTwinStatusBadge(statusSummary);

    const menuItems: IKebabMenuItem[] = [
        { label: 'Подробнее', onClick: () => onOpenDetails(twin) },
        { label: 'Редактировать', onClick: () => onOpenEdit(twin) },
        { label: 'Экспорт JSON', onClick: () => onExportTwin(twin) },
        {
            label: 'Удалить',
            variant: 'danger',
            dividerBefore: true,
            onClick: () => onDeleteTwin(twin),
        },
    ];

    const channelsCount = twin.channels.length;
    const relationsCount = twin.relations.length;
    const preview = twin.channels.slice(0, PREVIEW_CHANNELS_LIMIT);

    return (
        <article
            className={styles.card}
            onClick={() => onOpenDetails(twin)}
        >
            <header className={styles.header}>
                <h3 className={styles.title}>
                    <button
                        type="button"
                        className={styles.titleButton}
                        onClick={(e) => {
                            e.stopPropagation();
                            onOpenDetails(twin);
                        }}
                    >
                        {twin.name}
                    </button>
                </h3>
                <KebabMenu
                    ariaLabel={`Действия для двойника ${twin.name}`}
                    items={menuItems}
                />
            </header>

            <p className={styles.meta}>
                {twin.twin_id} · {TWIN_TYPE_LABELS[twin.type] || twin.type}
            </p>

            {twin.description && <p className={styles.description}>{twin.description}</p>}

            {preview.length > 0 && (
                <ul className={styles.values}>
                    {preview.map((binding) => {
                        const deviceConfig = devicesMap.get(binding.device_id);
                        const channelConfig = deviceConfig?.channels?.find(
                            (c) => c.channel_id === binding.channel_id,
                        );
                        const label = getTwinBindingDisplayName(binding, channelConfig);
                        const itemKey = `${binding.device_id}:${binding.channel_id}:${binding.role}`;

                        return (
                            <li
                                key={itemKey}
                                className={styles.value}
                            >
                                <span className={styles.valueLabel}>{label}</span>
                                <TwinChannelValue
                                    deviceConfig={deviceConfig}
                                    channelConfig={channelConfig}
                                    label={label}
                                />
                            </li>
                        );
                    })}
                </ul>
            )}

            <footer className={styles.footer}>
                <StatusBadge
                    variant={statusBadge.variant}
                    label={statusBadge.label}
                    tooltip={
                        statusSummary.unresolvedCount > 0
                            ? `Не найдено каналов: ${statusSummary.unresolvedCount}`
                            : undefined
                    }
                />
                <span className={styles.counts}>
                    {channelsCount} {pluralizeRu(channelsCount, ['канал', 'канала', 'каналов'])} ·{' '}
                    {relationsCount} {pluralizeRu(relationsCount, ['связь', 'связи', 'связей'])}
                </span>
            </footer>
        </article>
    );
}
