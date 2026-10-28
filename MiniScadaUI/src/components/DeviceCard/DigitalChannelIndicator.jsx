import { memo } from 'react';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import styles from './DeviceCard.module.css';

/**
 * Атомарный компонент визуализации дискретного канала (DI / DO).
 * Самостоятельно подписывается на срез состояния конкретного channelId из Zustand,
 * предотвращая лишние ререндеры родительской карточки устройства.
 *
 * @param {Object} props
 * @param {import('../../types').IChannelConfig} props.channel - Конфигурация канала
 */
function DigitalChannelIndicator({ channel }) {
  const channelId = channel?.channel_id;

  // Атомарная подписка на статус подключения к бэкенду и состояние канала
  const isConnected = useTelemetryStore((state) => state.isConnected);
  const telemetry = useTelemetryStore((state) => (channelId ? state.channels[channelId] : undefined));

  const isCommFailure = !isConnected || telemetry?.quality === 'COMM_FAILURE';

  // Определение булевого значения канала: приоритет рантайм-телеметрии, затем начальная симуляция
  let isOn = false;
  if (!isCommFailure && telemetry && telemetry.value !== undefined && telemetry.value !== null) {
    isOn = Boolean(telemetry.value);
  } else if (!isCommFailure && channel?.simulation?.initial_value !== undefined) {
    isOn = Boolean(channel.simulation.initial_value);
  }

  const quality = !isConnected ? 'DISCONNECTED' : (telemetry?.quality || 'GOOD');
  const qualitySuffix = quality !== 'GOOD' ? ` [${quality}]` : '';
  const statusLabel = isCommFailure ? 'НЕТ СВЯЗИ' : isOn ? 'ON' : 'OFF';

  let circleClass = styles.circleOff;
  if (isCommFailure) {
    circleClass = styles.circleError;
  } else if (isOn) {
    circleClass = styles.circleOn;
  }

  return (
    <div
      className={styles.indicatorItem}
      title={`${channel?.name || channelId} (${statusLabel})${qualitySuffix}`}
    >
      <span
        className={`${styles.circle} ${circleClass}`}
        aria-label={`${channelId} ${isCommFailure ? 'нет связи' : isOn ? 'включен' : 'выключен'}`}
      />
      <span className={styles.channelId}>{channelId}</span>
    </div>
  );
}

export default memo(DigitalChannelIndicator);
