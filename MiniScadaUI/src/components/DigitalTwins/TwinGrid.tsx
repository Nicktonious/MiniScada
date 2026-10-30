import { memo, useMemo } from 'react';
import type { IDigitalTwin } from '../../types/digitalTwin';
import type { IDeviceConfigCompat } from '../../utils/deviceAdapter';
import TwinCard from './TwinCard';
import styles from './TwinGrid.module.css';

export interface TwinGridProps {
    readonly twins: readonly IDigitalTwin[];
    readonly devices: readonly IDeviceConfigCompat[];
    readonly onOpenDetails: (twin: IDigitalTwin) => void;
    readonly onOpenEdit: (twin: IDigitalTwin) => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
    readonly onDeleteTwin: (twin: IDigitalTwin) => void;
}

/**
 * Сетка карточек цифровых двойников.
 */
function TwinGrid({ twins, devices, ...handlers }: TwinGridProps) {
    const devicesMap = useMemo(
        () => new Map<string, IDeviceConfigCompat>(devices.map((d) => [d.device_id, d])),
        [devices],
    );

    return (
        <section className={styles.grid}>
            {twins.map((twin) => (
                <TwinCard
                    key={twin.twin_id}
                    twin={twin}
                    devicesMap={devicesMap}
                    {...handlers}
                />
            ))}
        </section>
    );
}

export default memo(TwinGrid);
