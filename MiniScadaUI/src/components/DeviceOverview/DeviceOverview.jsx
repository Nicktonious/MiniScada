import { memo } from 'react';
import DeviceCard from '../DeviceCard/DeviceCard';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import styles from './DeviceOverview.module.css';

/**
 * Вкладка "Устройства" (DeviceOverview).
 * Отображает список сконфигурированных модулей ввода-вывода в виде CSS Grid.
 * 
 * Внимание: Данные телеметрии больше НЕ пробрасываются через props сверху вниз!
 * Компонент рендерит исключительно статическую структуру устройств,
 * а карточки и индикаторы самостоятельно обращаются к useTelemetryStore.
 *
 * @param {Object} props
 * @param {import('../../types').IDeviceConfig[]} props.devices - Список конфигураций устройств
 */
function DeviceOverview({ devices = [] }) {
  const safeDevices = Array.isArray(devices) ? devices : [];

  // Читаем статус связи с сервером и карту состояний устройств из глобального стора
  const isConnected = useTelemetryStore((state) => state.isConnected);
  const devicesRuntime = useTelemetryStore((state) => state.devices);

  // Подсчет сводной статистики
  let onlineDevicesCount = 0;
  let totalChannels = 0;

  safeDevices.forEach((dev) => {
    if (!dev) return;
    const isOnline = isConnected && Boolean(devicesRuntime[dev.device_id]?.is_online);
    if (isOnline) {
      onlineDevicesCount += 1;
    }
    if (Array.isArray(dev.channels)) {
      totalChannels += dev.channels.length;
    }
  });

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.titleArea}>
          <h2 className={styles.title}>Устройства</h2>
          <p className={styles.subtitle}>
            Сырая конфигурация и текущее состояние модулей ввода-вывода Modbus
          </p>
        </div>

        <div className={styles.statsBar}>
          <div className={styles.statBadge}>
            <span>Устройств:</span>
            <span className={styles.statValue}>
              {onlineDevicesCount}/{safeDevices.length} онлайн
            </span>
          </div>
          <div className={styles.statBadge}>
            <span>Каналов:</span>
            <span className={styles.statValue}>{totalChannels}</span>
          </div>
        </div>
      </header>

      {/* Сетка CSS Grid для карточек устройств */}
      {safeDevices.length > 0 ? (
        <section className={styles.grid} aria-label="Список модулей ввода-вывода">
          {safeDevices.map((device) => {
            if (!device || !device.device_id) {
              return null;
            }
            return (
              <DeviceCard
                key={device.device_id}
                device={device}
              />
            );
          })}
        </section>
      ) : (
        <div className={styles.emptyState}>
          <div className={styles.emptyTitle}>Нет подключенных устройств</div>
          <div className={styles.emptyText}>
            Конфигурационные файлы устройств не обнаружены или список пуст.
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(DeviceOverview);
