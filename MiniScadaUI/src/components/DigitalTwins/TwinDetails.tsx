import { useMemo } from 'react';
import type { IDeviceConfig } from '../../types';
import {
    TWIN_RELATION_LABELS,
    TWIN_TYPE_LABELS,
    type IDigitalTwin,
    type ITwinChannelBinding,
} from '../../types/digitalTwin';
import { getTwinBindingDisplayName } from '../../utils/channelUtils';
import { Button, EmptyState } from '../ui';
import { TwinChannelValue } from './TwinChannelValue';
import styles from './TwinDetails.module.css';

interface BindingRowProps {
    readonly binding: ITwinChannelBinding;
    readonly devicesMap: ReadonlyMap<string, IDeviceConfig>;
}

function BindingRow({ binding, devicesMap }: BindingRowProps) {
    const deviceConfig = devicesMap.get(binding.device_id);
    const channelConfig = deviceConfig?.channels?.find((c) => c.channel_id === binding.channel_id);
    const title = getTwinBindingDisplayName(binding, channelConfig);
    const metaText = Object.entries(binding.meta ?? {})
        .map(([key, value]) => `${key}: ${value}`)
        .join(' · ');

    return (
        <li className={styles.binding}>
            <span className={styles.bindingTitle}>{title}</span>
            <span className={styles.bindingValue}>
                <TwinChannelValue
                    deviceConfig={deviceConfig}
                    channelConfig={channelConfig}
                    label={title}
                />
            </span>
            <span className={styles.bindingSource}>
                {deviceConfig?.name || binding.device_id} / {binding.channel_id}
                {metaText && ` · ${metaText}`}
            </span>
        </li>
    );
}

export interface TwinDetailsProps {
    readonly twin: IDigitalTwin;
    readonly devices: readonly IDeviceConfig[];
    readonly onSwitchToEdit: () => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
}

/**
 * Подробный просмотр цифрового двойника внутри модального окна:
 * паспорт, свойства, связи и живая телеметрия привязанных каналов.
 */
export default function TwinDetails({
    twin,
    devices,
    onSwitchToEdit,
    onExportTwin,
}: TwinDetailsProps) {
    const devicesMap = useMemo(
        () => new Map<string, IDeviceConfig>(devices.map((d) => [d.device_id, d])),
        [devices],
    );
    const properties = Object.entries(twin.properties);

    return (
        <article className={styles.details}>
            <header className={styles.header}>
                <div>
                    <h3 className={styles.title}>{twin.name}</h3>
                    <p className={styles.meta}>
                        {twin.twin_id} · {TWIN_TYPE_LABELS[twin.type] || twin.type}
                    </p>
                    {twin.description && <p className={styles.description}>{twin.description}</p>}
                </div>
                <div className={styles.actions}>
                    <Button
                        variant="secondary"
                        onClick={() => onExportTwin(twin)}
                    >
                        Экспорт JSON
                    </Button>
                    <Button
                        variant="primary"
                        onClick={onSwitchToEdit}
                    >
                        Редактировать
                    </Button>
                </div>
            </header>

            {(properties.length > 0 || twin.relations.length > 0) && (
                <section className={styles.columns}>
                    {properties.length > 0 && (
                        <dl className={styles.list}>
                            {properties.map(([key, value]) => (
                                <div
                                    key={key}
                                    className={styles.listRow}
                                >
                                    <dt>{key}</dt>
                                    <dd>{String(value)}</dd>
                                </div>
                            ))}
                        </dl>
                    )}

                    {twin.relations.length > 0 && (
                        <ul className={styles.list}>
                            {twin.relations.map((rel) => (
                                <li
                                    key={`${rel.relation_type}-${rel.target_twin_id}`}
                                    className={styles.listRow}
                                >
                                    <span>
                                        {TWIN_RELATION_LABELS[rel.relation_type] ||
                                            rel.relation_type}
                                    </span>
                                    <span className={styles.mono}>{rel.target_twin_id}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {twin.channels.length === 0 ? (
                <EmptyState
                    compact
                    title="Каналы не привязаны. Добавьте их в режиме редактирования."
                />
            ) : (
                <ul className={styles.bindings}>
                    {twin.channels.map((binding) => {
                        const itemKey = `${binding.device_id}:${binding.channel_id}:${binding.role}`;
                        return (
                            <BindingRow
                                key={itemKey}
                                binding={binding}
                                devicesMap={devicesMap}
                            />
                        );
                    })}
                </ul>
            )}
        </article>
    );
}
