import { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { APP_TABS, type AppTabId } from './constants/navigation';
import { AppShellLayout } from './components/layout';
import { Sidebar, NavBar } from './features/workspaces';
import { DeviceOverview } from './features/devices';
import { ChannelsOverview } from './features/channels';
import { DigitalTwinsOverview } from './features/twins';
import { MonitoringView } from './features/monitoring';
import { GrafanaView } from './features/grafana';
import { initTelemetryService } from './services/TelemetryHandler';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import './App.css';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: 1,
        },
    },
});

export function App() {
    const [activeTab, setActiveTab] = useState<AppTabId>(APP_TABS.DEVICES);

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
        <QueryClientProvider client={queryClient}>
            <AppShellLayout
                sidebar={
                    <Sidebar
                        activeTab={activeTab}
                        onTabChange={setActiveTab}
                    />
                }
                topBar={<NavBar />}
            >
                {activeTab === APP_TABS.DEVICES && <DeviceOverview />}

                {activeTab === APP_TABS.CHANNELS && <ChannelsOverview />}

                {activeTab === APP_TABS.TWINS && <DigitalTwinsOverview />}

                {activeTab === APP_TABS.MONITORING && <MonitoringView />}

                {activeTab === APP_TABS.GRAFANA && <GrafanaView />}
            </AppShellLayout>
        </QueryClientProvider>
    );
}

export default App;
