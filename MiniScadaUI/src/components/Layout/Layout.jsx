import NavBar from '../NavBar/NavBar';
import styles from './Layout.module.css';

/**
 * Базовый компонент каркаса приложения (Layout) с верхней панелью навигации.
 *
 * @param {Object} props
 * @param {'devices' | 'monitoring'} props.activeTab - Активная вкладка
 * @param {(tab: 'devices' | 'monitoring') => void} props.onTabChange - Обработчик переключения вкладки
 * @param {string} [props.systemStatus] - Статус системы
 * @param {import('react').ReactNode} props.children - Контент активного экрана
 */
export default function Layout({
  activeTab = 'devices',
  onTabChange,
  systemStatus,
  children,
}) {
  return (
    <div className={styles.wrapper}>
      <NavBar
        activeTab={activeTab}
        onTabChange={onTabChange}
        systemStatus={systemStatus}
      />
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>MiniScada Industrial Interface</span>
          <span className={styles.footerNote}>React 19 • Modbus TCP/RTU</span>
        </div>
      </footer>
    </div>
  );
}
