import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { useWorkspaceStore } from '../store/useWorkspaceStore.ts';
import { useDeviceConfigStore } from '../store/useDeviceConfigStore.ts';
import { useTwinConfigStore } from '../store/useTwinConfigStore.ts';
import { useDashboardStore } from '../store/useDashboardStore.ts';

describe('Zustand useWorkspaceStore', () => {
    let originalFetch;
    let mockWorkspacesDb;

    beforeEach(() => {
        mockWorkspacesDb = new Map();
        originalFetch = globalThis.fetch;

        globalThis.fetch = async (url, options = {}) => {
            const urlStr = String(url);
            const method = (options.method || 'GET').toUpperCase();
            const pathname = new URL(urlStr, 'http://localhost:5001').pathname;

            // GET /api/workspaces/active
            if (pathname === '/api/workspaces/active' && method === 'GET') {
                const active = Array.from(mockWorkspacesDb.values()).find((w) => w.is_active);
                if (!active) {
                    return new Response(JSON.stringify({ detail: 'No active workspace' }), {
                        status: 404,
                        headers: { 'Content-Type': 'application/json' },
                    });
                }
                return new Response(JSON.stringify({ workspace: active }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }

            // GET /api/workspaces
            if (pathname === '/api/workspaces' && method === 'GET') {
                const list = Array.from(mockWorkspacesDb.values()).map((ws) => ({
                    workspace_id: ws.workspace_id,
                    name: ws.name,
                    description: ws.description,
                    is_active: ws.is_active,
                    device_count: ws.devices?.length ?? 0,
                    twin_count: ws.twins?.length ?? 0,
                    created_at: ws.created_at,
                    updated_at: ws.updated_at,
                }));
                return new Response(JSON.stringify({ workspaces: list }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }

            // POST /api/workspaces
            if (pathname === '/api/workspaces' && method === 'POST') {
                const body = JSON.parse(options.body || '{}');
                const id = `ws_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
                const nowIso = new Date().toISOString();
                if (body.is_active) {
                    for (const [key, val] of mockWorkspacesDb.entries()) {
                        mockWorkspacesDb.set(key, { ...val, is_active: false });
                    }
                }
                const ws = {
                    workspace_id: id,
                    name: body.name,
                    description: body.description,
                    is_active: body.is_active ?? true,
                    devices: body.devices || [],
                    twins: body.twins || [],
                    dashboard: body.dashboard || null,
                    created_at: nowIso,
                    updated_at: nowIso,
                };
                mockWorkspacesDb.set(id, ws);
                return new Response(JSON.stringify({ workspace: ws }), {
                    status: 201,
                    headers: { 'Content-Type': 'application/json' },
                });
            }

            // PUT /api/workspaces/:id
            const putMatch = pathname.match(/^\/api\/workspaces\/([^/]+)$/);
            if (putMatch && method === 'PUT') {
                const id = decodeURIComponent(putMatch[1]);
                const body = JSON.parse(options.body || '{}');
                const existing = mockWorkspacesDb.get(id);
                if (!existing) {
                    return new Response(JSON.stringify({ detail: 'Not found' }), {
                        status: 404,
                        headers: { 'Content-Type': 'application/json' },
                    });
                }
                const updated = {
                    ...existing,
                    ...body,
                    workspace_id: id,
                    updated_at: new Date().toISOString(),
                };
                mockWorkspacesDb.set(id, updated);
                return new Response(JSON.stringify({ workspace: updated }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }

            // POST /api/workspaces/:id/activate
            const activateMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/activate$/);
            if (activateMatch && method === 'POST') {
                const id = decodeURIComponent(activateMatch[1]);
                const existing = mockWorkspacesDb.get(id);
                if (!existing) {
                    return new Response(JSON.stringify({ detail: 'Not found' }), {
                        status: 404,
                        headers: { 'Content-Type': 'application/json' },
                    });
                }
                for (const [key, val] of mockWorkspacesDb.entries()) {
                    mockWorkspacesDb.set(key, { ...val, is_active: key === id });
                }
                const activated = { ...existing, is_active: true };
                mockWorkspacesDb.set(id, activated);
                return new Response(JSON.stringify({ workspace: activated }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }

            // DELETE /api/workspaces/:id
            const deleteMatch = pathname.match(/^\/api\/workspaces\/([^/]+)$/);
            if (deleteMatch && method === 'DELETE') {
                const id = decodeURIComponent(deleteMatch[1]);
                mockWorkspacesDb.delete(id);
                return new Response(JSON.stringify({ success: true }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                });
            }

            return new Response(JSON.stringify({ detail: 'Mock route not found' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        useWorkspaceStore.getState().reset();
        useDeviceConfigStore.getState().reset();
        useTwinConfigStore.getState().reset();
        useDashboardStore.getState().reset();
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    test('начальное состояние — черновик без активного рабочего пространства', () => {
        const state = useWorkspaceStore.getState();
        assert.equal(state.activeWorkspace, null);
        assert.equal(state.workspaces.length, 0);
        assert.equal(state.isLoading, false);
    });

    test('saveWorkspace сохраняет новое рабочее пространство из текущих конфигураций', async () => {
        const customDevice = {
            device_id: 'test_dev_1',
            name: 'Тестовый контроллер 1',
            slave_id: 1,
            enabled: true,
            tcp: { host: '192.168.1.10', port: 502, timeout_ms: 1000 },
            channels: [],
        };
        useDeviceConfigStore.getState().setDevices([customDevice]);

        const customTwin = {
            schema_version: '2.0',
            twin_id: 'twin_test_1',
            name: 'Тестовый двойник',
            dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
            type: 'equipment',
            properties: { desired: { speed_rpm: { value: 1500 } }, reported: { speed_rpm: { value: 1500 } } },
            telemetry: [],
            components: {},
            relationships: [],
        };
        useTwinConfigStore.getState().setTwins([customTwin]);

        const saved = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Стенд водоподготовки',
            description: 'Основная насосная станция',
        });

        assert.ok(saved.workspace_id);
        assert.equal(saved.name, 'Стенд водоподготовки');
        assert.equal(saved.description, 'Основная насосная станция');
        assert.equal(saved.is_active, true);
        assert.equal(saved.devices.length, 1);
        assert.equal(saved.devices[0].device_id, 'test_dev_1');
        assert.equal(saved.twins.length, 1);
        assert.equal(saved.twins[0].twin_id, 'twin_test_1');

        const state = useWorkspaceStore.getState();
        assert.equal(state.activeWorkspace?.name, 'Стенд водоподготовки');
        assert.equal(state.workspaces.length, 1);
        assert.equal(state.workspaces[0].workspace_id, saved.workspace_id);
        assert.equal(state.workspaces[0].is_active, true);
    });

    test('saveWorkspace с флагом asNew: false обновляет текущее активное пространство', async () => {
        const initial = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Стенд 1',
            description: 'Первоначальное описание',
        });

        assert.equal(useWorkspaceStore.getState().workspaces.length, 1);

        // Обновляем текущее рабочее пространство
        const updated = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Стенд 1 (Редакция 2)',
            description: 'Обновленное описание',
            asNew: false,
        });

        assert.equal(updated.workspace_id, initial.workspace_id);
        assert.equal(updated.name, 'Стенд 1 (Редакция 2)');
        assert.equal(updated.description, 'Обновленное описание');

        const state = useWorkspaceStore.getState();
        // Количество пространств не должно увеличиться
        assert.equal(state.workspaces.length, 1);
        assert.equal(state.workspaces[0].name, 'Стенд 1 (Редакция 2)');
        assert.equal(state.activeWorkspace?.name, 'Стенд 1 (Редакция 2)');
    });

    test('saveWorkspace с флагом asNew: true создает новое пространство и деактивирует старое', async () => {
        const first = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Стенд 1',
        });

        const second = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Стенд 2 (Ответвление)',
            asNew: true,
        });

        assert.notEqual(first.workspace_id, second.workspace_id);

        const state = useWorkspaceStore.getState();
        assert.equal(state.workspaces.length, 2);
        assert.equal(state.activeWorkspace?.workspace_id, second.workspace_id);

        const firstInList = state.workspaces.find((w) => w.workspace_id === first.workspace_id);
        const secondInList = state.workspaces.find((w) => w.workspace_id === second.workspace_id);

        assert.equal(firstInList?.is_active, false);
        assert.equal(secondInList?.is_active, true);
    });

    test('activateWorkspace переключает активное пространство и восстанавливает devices и twins', async () => {
        // Создаем стенд А
        useDeviceConfigStore.getState().setDevices([
            {
                device_id: 'dev_A',
                name: 'Устройство А',
                slave_id: 1,
                enabled: true,
                tcp: { host: 'localhost', port: 502, timeout_ms: 500 },
                channels: [],
            },
        ]);
        useTwinConfigStore.getState().setTwins([
            {
                schema_version: '2.0',
                twin_id: 'twin_A',
                name: 'Двойник А',
                dtdl_model_id: 'dtmi:miniscada:models:equipment;2',
                type: 'equipment',
                properties: { desired: {}, reported: {} },
                telemetry: [],
                components: {},
                relationships: [],
            },
        ]);
        const wsA = await useWorkspaceStore.getState().saveWorkspace({ name: 'Стенд А' });

        // Создаем стенд Б
        useDeviceConfigStore.getState().setDevices([
            {
                device_id: 'dev_B',
                name: 'Устройство Б',
                slave_id: 2,
                enabled: true,
                tcp: { host: 'localhost', port: 502, timeout_ms: 500 },
                channels: [],
            },
        ]);
        useTwinConfigStore.getState().setTwins([
            {
                schema_version: '2.0',
                twin_id: 'twin_B',
                name: 'Двойник Б',
                dtdl_model_id: 'dtmi:miniscada:models:tank;2',
                type: 'tank',
                properties: { desired: {}, reported: {} },
                telemetry: [],
                components: {},
                relationships: [],
            },
        ]);
        const wsB = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Стенд Б',
            asNew: true,
        });

        // Сейчас активен Б
        assert.equal(useWorkspaceStore.getState().activeWorkspace?.workspace_id, wsB.workspace_id);
        assert.equal(useDeviceConfigStore.getState().devices[0].device_id, 'dev_B');
        assert.equal(useTwinConfigStore.getState().twins[0].twin_id, 'twin_B');

        // Активируем обратно стенд А
        await useWorkspaceStore.getState().activateWorkspace(wsA.workspace_id);

        assert.equal(useWorkspaceStore.getState().activeWorkspace?.workspace_id, wsA.workspace_id);
        assert.equal(useDeviceConfigStore.getState().devices[0].device_id, 'dev_A');
        assert.equal(useTwinConfigStore.getState().twins[0].twin_id, 'twin_A');
    });

    test('deleteWorkspace удаляет пространство и сбрасывает activeWorkspace, если оно было активным', async () => {
        const ws = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Стенд под удаление',
        });
        assert.equal(useWorkspaceStore.getState().workspaces.length, 1);
        assert.equal(useWorkspaceStore.getState().activeWorkspace?.workspace_id, ws.workspace_id);

        await useWorkspaceStore.getState().deleteWorkspace(ws.workspace_id);

        const state = useWorkspaceStore.getState();
        assert.equal(state.workspaces.length, 0);
        assert.equal(state.activeWorkspace, null);
    });

    test('ошибки бэкенда корректно пробрасываются и выставляются в error', async () => {
        globalThis.fetch = async () => {
            return new Response(JSON.stringify({ detail: 'Внутренняя ошибка сервера БД' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
            });
        };

        await assert.rejects(
            async () => {
                await useWorkspaceStore.getState().fetchWorkspaces();
            },
            {
                status: 500,
            },
        );

        const state = useWorkspaceStore.getState();
        assert.equal(state.isLoading, false);
        assert.equal(state.error, 'Внутренняя ошибка сервера БД');
    });

    test('активация пространства с dashboard: null сбрасывает графики дашборда', async () => {
        // Устанавливаем график на дашборд
        useDashboardStore.getState().addChart({
            device_id: 'dev_1',
            channel_id: 'ch_1',
            channel_type: 'AI',
            custom_title: 'График давления',
        });
        assert.equal(useDashboardStore.getState().charts.length, 1);

        // Сохраняем пространство А (с этим графиком)
        await useWorkspaceStore.getState().saveWorkspace({ name: 'Пространство с графиком' });

        // Сбрасываем дашборд вручную и создаем пространство Б без графиков (dashboard: null)
        useDashboardStore.getState().reset();
        const wsEmpty = await useWorkspaceStore.getState().saveWorkspace({
            name: 'Пустое пространство',
            asNew: true,
        });

        // Снова наполняем дашборд графиком
        useDashboardStore.getState().addChart({
            device_id: 'dev_2',
            channel_id: 'ch_2',
            channel_type: 'DI',
        });
        assert.equal(useDashboardStore.getState().charts.length, 1);

        // Активируем пустое пространство wsEmpty (где dashboard: null)
        await useWorkspaceStore.getState().activateWorkspace(wsEmpty.workspace_id);

        // Дашборд должен быть сброшен
        assert.equal(useDashboardStore.getState().charts.length, 0);
    });
});
