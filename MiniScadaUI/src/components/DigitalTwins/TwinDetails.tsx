import {
    TWIN_RELATION_LABELS,
    TWIN_TYPE_LABELS,
    type IDigitalTwin,
    type ITwinChannelBinding,
} from '../../types/digitalTwin';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import { Button, EmptyState } from '../ui';
import { TwinChannelValue } from './TwinChannelValue';
import styles from './TwinDetails.module.css';

interface BindingRowProps {
    readonly binding: ITwinChannelBinding;
    readonly devicesMap: ReadonlyMap<string, IDeviceConfigCompat>;
}

function BindingRow({ binding, devicesMap }: BindingRowProps) {
    const deviceConfig = devicesMap.get(binding.device_id);
    const channelConfig = deviceConfig?.channels?.find((c) => c.channel_id === binding.channel_id);
    const title = binding.label || channelConfig?.alias || channelConfig?.name || binding.role;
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
    readonly devices: readonly IDeviceConfigCompat[];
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
    const devicesMap = new Map<string, IDeviceConfigCompat>(devices.map((d) => [d.device_id, d]));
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
                    {twin.channels.map((binding) => (
                        <BindingRow
                            key={binding.role}
                            binding={binding}
                            devicesMap={devicesMap}
                        />
                    ))}
                </ul>
            )}
        </article>
    );
}
