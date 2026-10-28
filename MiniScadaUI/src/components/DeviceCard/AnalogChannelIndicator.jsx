import { memo } from 'react';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import styles from './DeviceCard.module.css';

/**
 * Атомарный компонент визуализации аналогового канала (AI).
 * Самостоятельно подписывается на срез состояния конкретного channelId из Zustand store,
 * отображая масштабированное значение в формате: [ID]: [Value] [Unit].
 *
 * @param {Object} props
 * @param {import('../../types').IChannelConfig} props.channel - Конфигурация канала
 */
function AnalogChannelIndicator({ channel }) {
  const channelId = channel?.channel_id;

  // Атомарная подписка на статус подключения к бэкенду и состояние канала
  const isConnected = useTelemetryStore((state) => state.isConnected);
  const telemetry = useTelemetryStore((state) => (channelId ? state.channels[channelId] : undefined));

  const unit = channel?.physical_range?.unit
    ? ` ${channel.physical_range.unit}`
    : telemetry?.unit
    ? ` ${telemetry.unit}`
    : '';

  const isCommFailure = !isConnected || telemetry?.quality === 'COMM_FAILURE';

  let valueText = '—';
  if (!isCommFailure && telemetry && telemetry.value !== null && telemetry.value !== undefined) {
    const val = telemetry.engineering_value !== undefined ? telemetry.engineering_value : telemetry.value;
    if (typeof val === 'number') {
      valueText = `${val.toFixed(2)}${unit}`;
    } else if (val !== undefined && val !== null) {
      valueText = `${val}${unit}`;
    }
  } else if (!isCommFailure && channel?.simulation?.initial_value !== undefined) {
    const initVal = Number(channel.simulation.initial_value);
    valueText = `${isNaN(initVal) ? channel.simulation.initial_value : initVal.toFixed(2)}${unit}`;
  } else {
    valueText = '—';
  }

  const quality = !isConnected ? 'DISCONNECTED' : (telemetry?.quality || 'GOOD');
  const rangeInfo = channel?.physical_range
    ? ` (${channel.physical_range.min_val}..${channel.physical_range.max_val}${unit})`
    : '';
  const tooltip = `${channel?.name || channelId}${rangeInfo}${quality !== 'GOOD' ? ` [${quality}]` : ''}`;

  return (
    <div className={styles.aiItem} title={tooltip}>
      <span className={styles.aiId}>{channelId}:</span>
      <span className={styles.aiText}>{valueText}</span>
    </div>
  );
}

export default memo(AnalogChannelIndicator);
