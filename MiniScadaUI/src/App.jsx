import { useState, useEffect } from 'react';
import Layout from './components/Layout/Layout';
import DeviceOverview from './components/DeviceOverview/DeviceOverview';
import ChannelsOverview from './components/ChannelsOverview/ChannelsOverview';
import DigitalTwinsOverview from './components/DigitalTwins/DigitalTwinsOverview';
import MonitoringView from './components/Monitoring/MonitoringView';
import { initTelemetryService } from './services/TelemetryHandler';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import './App.css';

export default function App() {
    const [activeTab, setActiveTab] = useState('devices');

    // Инициализация слоя SSE, загрузка активного рабочего пространства и списка конфигураций
    useEffect(() => {
        const cleanupSSE = initTelemetryService();
        void useWorkspaceStore.getState().fetchActiveWorkspace();
        void useWorkspaceStore.getState().fetchWorkspaces();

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

            {activeTab === 'monitoring' && <MonitoringView />}
        </Layout>
    );
}
