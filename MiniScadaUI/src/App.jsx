import { useState, useEffect } from 'react';
import Layout from './components/Layout/Layout';
import DeviceOverview from './components/DeviceOverview/DeviceOverview';
import ChannelsOverview from './components/ChannelsOverview/ChannelsOverview';
import DigitalTwinsOverview from './components/DigitalTwins/DigitalTwinsOverview';
import { initTelemetryService } from './services/TelemetryHandler';
import { useDeviceConfigStore } from './store/useDeviceConfigStore';
import './App.css';

export default function App() {
    const [activeTab, setActiveTab] = useState('devices');

    // Инициализация слоя SSE и загрузка конфигурации устройств в Zustand-стор
    useEffect(() => {
        const cleanupSSE = initTelemetryService();
        void useDeviceConfigStore.getState().fetchDevices();

        return () => {
            cleanupSSE();
        };
    }, []);

    return (
        <Layout
            activeTab={activeTab}
            onTabChange={setActiveTab}
        >
            {activeTab === 'devices' && <DeviceOverview />}

            {activeTab === 'channels' && <ChannelsOverview />}

            {activeTab === 'twins' && <DigitalTwinsOverview />}
        </Layout>
    );
}
