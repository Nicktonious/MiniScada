import { useTelemetryStore } from '../../store/useTelemetryStore';
import styles from './NavBar.module.css';

/**
 * Минималистичная панель навигации для переключения вкладок
 * с визуальным индикатором статуса сетевого подключения SSE.
 *
 * @param {Object} props
 * @param {'devices' | 'monitoring'} props.activeTab - Идентификатор текущей активной вкладки
 * @param {(tabId: 'devices' | 'monitoring') => void} props.onTabChange - Колбэк смены вкладки
 * @param {string} [props.systemStatus] - Опциональный кастомный текст статуса системы
 */
export default function NavBar({
  activeTab = 'devices',
  onTabChange,
  systemStatus,
}) {
  const tabs = [
    { id: 'devices', label: 'Устройства' },
    { id: 'monitoring', label: 'Мониторинг' },
  ];

  // Считываем статус связи из глобального хранилища Zustand
  const isConnected = useTelemetryStore((state) => state.isConnected);

  const statusText = isConnected
    ? (systemStatus || 'Система активна')
    : 'Связь с сервером потеряна';

  const handleTabClick = (tabId) => {
    if (typeof onTabChange === 'function') {
      try {
        onTabChange(tabId);
      } catch (err) {
        console.error('Ошибка при переключении вкладки навигации:', err);
      }
    }
  };

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brand} onClick={() => handleTabClick('devices')}>
          <span className={styles.logoDot} aria-hidden="true" />
          <span>MiniScada</span>
          <span className={styles.brandSub}>v1.0</span>
        </div>

        <nav className={styles.nav} role="tablist" aria-label="Основные разделы системы">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                className={`${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`}
                onClick={() => handleTabClick(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Индикатор связи со статусом из Zustand store */}
        <div
          className={styles.statusIndicator}
          title={isConnected ? 'Соединение с SSE сервером активно' : 'Нет подключения к серверу телеметрии'}
        >
          <span
            className={isConnected ? styles.onlineDot : styles.offlineDot}
            aria-hidden="true"
          />
          <span>{statusText}</span>
        </div>
      </div>
    </header>
  );
}
