import test, { describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { useWorkspaceStore } from '../store/useWorkspaceStore.ts';
import { useDeviceConfigStore } from '../store/useDeviceConfigStore.ts';
import { useTwinConfigStore } from '../store/useTwinConfigStore.ts';

describe('Zustand useWorkspaceStore', () => {
    beforeEach(() => {
        useWorkspaceStore.getState().reset();
        useDeviceConfigStore.getState().reset();
        useTwinConfigStore.getState().reset();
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
            schema_version: '1.0',
            twin_id: 'twin_test_1',
            name: 'Тестовый двойник',
            type: 'equipment',
            properties: { speed_rpm: 1500 },
            channels: [],
            relations: [],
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
                tcp: { host: '10.0.0.1', port: 502, timeout_ms: 500 },
                channels: [],
            },
        ]);
        useTwinConfigStore.getState().setTwins([
            {
                schema_version: '1.0',
                twin_id: 'twin_A',
                name: 'Двойник А',
                type: 'equipment',
                properties: {},
                channels: [],
                relations: [],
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
                tcp: { host: '10.0.0.2', port: 502, timeout_ms: 500 },
                channels: [],
            },
        ]);
        useTwinConfigStore.getState().setTwins([
            {
                schema_version: '1.0',
                twin_id: 'twin_B',
                name: 'Двойник Б',
                type: 'tank',
                properties: {},
                channels: [],
                relations: [],
            },
        ]);
        const wsB = await useWorkspaceStore.getState().saveWorkspace({ name: 'Стенд Б', asNew: true });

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
        const ws = await useWorkspaceStore.getState().saveWorkspace({ name: 'Стенд под удаление' });
        assert.equal(useWorkspaceStore.getState().workspaces.length, 1);
        assert.equal(useWorkspaceStore.getState().activeWorkspace?.workspace_id, ws.workspace_id);

        await useWorkspaceStore.getState().deleteWorkspace(ws.workspace_id);

        const state = useWorkspaceStore.getState();
        assert.equal(state.workspaces.length, 0);
        assert.equal(state.activeWorkspace, null);
    });
});
