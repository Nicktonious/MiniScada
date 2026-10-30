import { useTwinStatus } from '../../hooks/useTwinStatus';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../types/digitalTwin';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import { pluralizeRu } from '../../utils/pluralize';
import { KebabMenu, StatusBadge, type IKebabMenuItem } from '../ui';
import { TwinChannelValue } from './TwinChannelValue';
import styles from './TwinCard.module.css';

const PREVIEW_CHANNELS_LIMIT = 3;

export interface TwinCardProps {
    readonly twin: IDigitalTwin;
    readonly devicesMap: ReadonlyMap<string, IDeviceConfigCompat>;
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
    const status = useTwinStatus(twin, devicesMap);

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
                        const label =
                            binding.label ||
                            channelConfig?.alias ||
                            channelConfig?.name ||
                            binding.role;
                        return (
                            <li
                                key={binding.role}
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
                    variant={status.variant}
                    label={status.label}
                    tooltip={
                        status.unresolvedCount > 0
                            ? `Не найдено каналов: ${status.unresolvedCount}`
                            : undefined
                    }
                />
                <span className={styles.counts}>
                    {channelsCount}{' '}
                    {pluralizeRu(channelsCount, ['канал', 'канала', 'каналов'])} · {relationsCount}{' '}
                    {pluralizeRu(relationsCount, ['связь', 'связи', 'связей'])}
                </span>
            </footer>
        </article>
    );
}
