import { memo } from 'react';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import DigitalChannelIndicator from './DigitalChannelIndicator';
import AnalogChannelIndicator from './AnalogChannelIndicator';
import styles from './DeviceCard.module.css';

/**
 * Карточка Modbus-устройства с выводом информации о подключении
 * и визуализацией дискретных (DI/DO) и аналоговых (AI) каналов.
 * 
 * Внимание: Данные телеметрии больше НЕ пробрасываются через props!
 * Дочерние индикаторы подписываются на свои ID каналов напрямую через useTelemetryStore.
 *
 * @param {Object} props
 * @param {import('../../types').IDeviceConfig} props.device - Статическая конфигурация устройства
 */
function DeviceCard({ device }) {
  const deviceId = device?.device_id;

  // Атомарная подписка на статус подключения к бэкенду и телеметрию конкретного устройства
  const isConnected = useTelemetryStore((state) => state.isConnected);
  const isDeviceOnline = useTelemetryStore((state) => (deviceId ? Boolean(state.devices[deviceId]?.is_online) : false));
  const deviceEndpoint = useTelemetryStore((state) => (deviceId ? state.devices[deviceId]?.endpoint : undefined));

  if (!device) {
    return null;
  }

  // Устройство считается онлайн ТОЛЬКО если есть связь с бэкендом И опрос устройства успешен
  const isOnline = isConnected && isDeviceOnline;

  // Извлечение параметров подключения (поддержка формата DeviceDTO и схемы config.schema.json)
  let connectionInfo = {
    protocol: 'Modbus TCP',
    endpoint: deviceEndpoint || '—',
    timeout: '—',
    slaveId: device.slave_id ?? 1,
    polling: device.polling?.poll_interval_ms
      ? `${device.polling.poll_interval_ms} мс`
      : '5000 мс',
  };

  try {
    // 1. Формат DTO от API бэкенда (/api/devices)
    if (device.tcp) {
      connectionInfo.protocol = 'Modbus TCP';
      connectionInfo.endpoint = `${device.tcp.host}:${device.tcp.port}`;
      connectionInfo.timeout = device.tcp.timeout_ms ? `${device.tcp.timeout_ms} мс` : '—';
    } else if (device.rtu) {
      connectionInfo.protocol = 'Modbus RTU';
      connectionInfo.endpoint = `${device.rtu.port} (${device.rtu.baudrate} бод)`;
      connectionInfo.timeout = device.rtu.timeout_ms ? `${device.rtu.timeout_ms} мс` : '—';
    }
    // 2. Вложенный формат схемы Common/config.schema.json (device.connection.tcp / rtu)
    else if (device.connection) {
      if (device.connection.type === 'tcp' && device.connection.tcp) {
        connectionInfo.protocol = 'Modbus TCP';
        connectionInfo.endpoint = `${device.connection.tcp.host}:${device.connection.tcp.port}`;
        connectionInfo.timeout = device.connection.tcp.timeout_ms ? `${device.connection.tcp.timeout_ms} мс` : '—';
      } else if (device.connection.type === 'rtu' && device.connection.rtu) {
        connectionInfo.protocol = 'Modbus RTU';
        connectionInfo.endpoint = `${device.connection.rtu.port} (${device.connection.rtu.baudrate} бод)`;
        connectionInfo.timeout = device.connection.rtu.timeout_ms ? `${device.connection.rtu.timeout_ms} мс` : '—';
      }
    }
  } catch (err) {
    console.error(`Ошибка парсинга параметров подключения для устройства ${device.device_id}:`, err);
  }

  // Разделение каналов по типам
  const channels = Array.isArray(device.channels) ? device.channels : [];
  const diChannels = channels.filter((ch) => ch && ch.type === 'DI');
  const doChannels = channels.filter((ch) => ch && ch.type === 'DO');
  const aiChannels = channels.filter((ch) => ch && ch.type === 'AI');

  return (
    <article className={styles.card}>
      {/* Шапка карточки */}
      <header className={styles.header}>
        <div className={styles.titleArea}>
          <h3 className={styles.title}>{device.name || 'Без названия'}</h3>
          <span className={styles.deviceId}>{device.device_id}</span>
        </div>
        <div
          className={`${styles.statusBadge} ${isOnline ? styles.statusOnline : styles.statusOffline}`}
          title={
            !isConnected
              ? 'Связь с сервером SCADA потеряна'
              : isOnline
              ? 'Устройство отвечает на запросы'
              : 'Связь с устройством потеряна (таймаут Modbus)'
          }
        >
          <span className={styles.statusDot} aria-hidden="true" />
          <span>{isOnline ? 'Online' : 'Offline'}</span>
        </div>
      </header>

      {/* Информация о подключении */}
      <div className={styles.connectionBox}>
        <div className={styles.connField}>
          <span className={styles.connLabel}>Протокол</span>
          <span className={styles.connValue}>{connectionInfo.protocol}</span>
        </div>
        <div className={styles.connField}>
          <span className={styles.connLabel}>Slave ID</span>
          <span className={styles.connValue}>#{connectionInfo.slaveId}</span>
        </div>
        <div className={styles.connField}>
          <span className={styles.connLabel}>Эндпоинт</span>
          <span className={styles.connValue} title={connectionInfo.endpoint}>
            {connectionInfo.endpoint}
          </span>
        </div>
        <div className={styles.connField}>
          <span className={styles.connLabel}>Опрос</span>
          <span className={styles.connValue}>{connectionInfo.polling}</span>
        </div>
      </div>

      {/* Секция каналов ввода-вывода с атомарными индикаторами */}
      <div className={styles.channelsSection}>
        {/* Горизонтальный ряд DI */}
        {diChannels.length > 0 && (
          <div className={styles.group}>
            <span className={styles.groupTitle}>Дискретные входы (DI)</span>
            <div className={styles.indicatorsRow}>
              {diChannels.map((channel) => (
                <DigitalChannelIndicator key={channel.channel_id} channel={channel} />
              ))}
            </div>
          </div>
        )}

        {/* Горизонтальный ряд DO */}
        {doChannels.length > 0 && (
          <div className={styles.group}>
            <span className={styles.groupTitle}>Дискретные выходы (DO)</span>
            <div className={styles.indicatorsRow}>
              {doChannels.map((channel) => (
                <DigitalChannelIndicator key={channel.channel_id} channel={channel} />
              ))}
            </div>
          </div>
        )}

        {/* Текстовый список AI в формате [ID]: [Value] [Unit] */}
        {aiChannels.length > 0 && (
          <div className={styles.group}>
            <span className={styles.groupTitle}>Аналоговые входы (AI)</span>
            <div className={styles.aiList}>
              {aiChannels.map((channel) => (
                <AnalogChannelIndicator key={channel.channel_id} channel={channel} />
              ))}
            </div>
          </div>
        )}

        {channels.length === 0 && (
          <div className={styles.emptyHint}>Нет сконфигурированных каналов</div>
        )}
      </div>
    </article>
  );
}

export default memo(DeviceCard);
