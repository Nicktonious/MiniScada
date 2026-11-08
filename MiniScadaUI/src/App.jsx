import { useState, useEffect } from 'react';
import { AppShellLayout } from './components/layout';
import Sidebar from './components/Sidebar/Sidebar';
import NavBar from './components/NavBar/NavBar';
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
        <AppShellLayout
            sidebar={
                <Sidebar
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                />
            }
            topBar={<NavBar />}
        >
            {activeTab === 'devices' && <DeviceOverview />}

            {activeTab === 'channels' && <ChannelsOverview />}

            {activeTab === 'twins' && <DigitalTwinsOverview />}

            {activeTab === 'monitoring' && <MonitoringView />}
        </AppShellLayout>
    );
}
