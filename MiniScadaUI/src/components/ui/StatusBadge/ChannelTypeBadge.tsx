import { memo } from 'react';
import type { ChannelType } from '../../../types';
import { cn } from '../../../utils/cn';
import styles from './StatusBadge.module.css';

export interface IChannelTypeBadgeProps {
    readonly type: ChannelType;
}

/**
 * Атомарный бейдж типа канала ввода-вывода (`DI`, `DO`, `AI`).
 */
export function ChannelTypeBadge({ type }: IChannelTypeBadgeProps) {
    return (
        <span
            className={cn(
                styles.typeBadge,
                type === 'AI' ? styles.typeAi : type === 'DO' ? styles.typeDo : styles.typeDi,
            )}
        >
            {type}
        </span>
    );
}

export default memo(ChannelTypeBadge);
