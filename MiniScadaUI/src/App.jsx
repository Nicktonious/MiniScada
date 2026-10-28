import { useState, useEffect } from 'react';
import Layout from './components/Layout/Layout';
import DeviceOverview from './components/DeviceOverview/DeviceOverview';
import { initialDevices } from './data/mockDevices';
import { initTelemetryService } from './services/TelemetryHandler';
import './App.css';

export default function App() {
  const [activeTab, setActiveTab] = useState('devices');
  const [devices, setDevices] = useState(initialDevices);

  // Инициализация слоя SSE и загрузка конфигурации устройств
  useEffect(() => {
    // 1. Запуск слушателя SSE потока телеметрии
    const cleanupSSE = initTelemetryService();

    // 2. Попытка загрузить актуальный список устройств с бэкенда
    const devicesApiUrl =
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DEVICES_URL) ||
      (typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/api/devices`
        : 'http://localhost:5001/api/devices');

    fetch(devicesApiUrl)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.devices && Array.isArray(data.devices) && data.devices.length > 0) {
          console.info(`[App] Загружено ${data.devices.length} устройств из API бэкенда`);
          setDevices(data.devices);
        }
      })
      .catch((err) => {
        console.warn('[App] Бэкенд недоступен для /api/devices, используем локальную конфигурацию:', err.message);
      });

    // Обязательная очистка ресурсов и отключение SSE при размонтировании
    return () => {
      cleanupSSE();
    };
  }, []);

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'devices' && (
        <DeviceOverview devices={devices} />
      )}

      {activeTab === 'monitoring' && (
        <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--text)' }}>
          <h2 style={{ color: 'var(--text-h)', marginBottom: '8px' }}>Вкладка &laquo;Мониторинг&raquo;</h2>
          <p>
            Управление группами каналов, кастомные дашборды и сохранение JSON-профилей (ТЗ №3).
          </p>
        </div>
      )}
    </Layout>
  );
}
