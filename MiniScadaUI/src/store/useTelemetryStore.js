/**
 * Глобальное хранилище состояния телеметрии на базе Zustand.
 * Единственный источник истины (Single Source of Truth) для рантайм-данных SCADA.
 */

import { create } from 'zustand';

/**
 * @typedef {Object} TelemetryState
 * @property {boolean} isConnected - Статус текущего сетевого подключения к бэкенду по SSE
 * @property {Record<string, any>} channels - Карта состояний каналов (ключ - channel_id)
 * @property {Record<string, any>} devices - Карта метаданных и статусов устройств (ключ - device_id)
 * @property {string|null} lastPollTimestamp - Метка времени последнего пакета опроса
 * @property {(status: boolean) => void} setConnectionStatus - Обновление статуса подключения
 * @property {(data: any) => void} updateTelemetry - Точечное обновление телеметрии каналов
 * @property {() => void} reset - Сброс состояния хранилища (для тестов/очистки)
 */

export const useTelemetryStore = create((set, get) => ({
  // Начальное состояние
  isConnected: false,
  channels: {},
  devices: {},
  lastPollTimestamp: null,

  /**
   * Установка флага подключения к SSE серверу.
   * @param {boolean} status
   */
  setConnectionStatus: (status) => {
    const prev = get().isConnected;
    if (prev !== status) {
      console.info(`[useTelemetryStore] Статус связи изменен: ${prev} -> ${status}`);
      set({ isConnected: Boolean(status) });
    }
  },

  /**
   * Точечное обновление словаря каналов в хранилище.
   * Поддерживает как композитный срез опроса всех устройств от ModbusPoller,
   * так и списки/единичные пакеты обновления телеметрии.
   * 
   * @param {any} data
   */
  updateTelemetry: (data) => {
    if (!data) return;

    set((state) => {
      let hasChanges = false;
      const nextChannels = { ...state.channels };
      const nextDevices = { ...state.devices };
      let timestamp = data.timestamp || state.lastPollTimestamp;

      // Вариант 1: Композитный снимок от ModbusPoller
      // { timestamp: "...", poll_interval_s: 5.0, devices: { device_id: { status, channels: { ch_id: {...} } } } }
      if (data.devices && typeof data.devices === 'object') {
        hasChanges = true;
        for (const [deviceId, dev] of Object.entries(data.devices)) {
          if (!dev) continue;

          const isOnline = dev.status === 'ONLINE' || dev.is_online === true;
          nextDevices[deviceId] = {
            device_id: deviceId,
            name: dev.name,
            status: dev.status || (isOnline ? 'connected' : 'error'),
            is_online: isOnline,
            endpoint: dev.endpoint,
            last_poll_timestamp: dev.timestamp || timestamp,
          };

          if (dev.channels && typeof dev.channels === 'object') {
            for (const [chId, chData] of Object.entries(dev.channels)) {
              if (!chData) continue;
              // Нормализуем поля (engineering_value и value) для совместимости
              nextChannels[chId] = {
                ...chData,
                engineering_value: chData.engineering_value !== undefined ? chData.engineering_value : chData.value,
              };
              hasChanges = true;
            }
          }
        }
      }
      // Вариант 2: Массив каналов [ { channel_id: '...', ... } ]
      else if (Array.isArray(data)) {
        for (const ch of data) {
          if (ch && ch.channel_id) {
            nextChannels[ch.channel_id] = {
              ...ch,
              engineering_value: ch.engineering_value !== undefined ? ch.engineering_value : ch.value,
            };
            hasChanges = true;
          }
        }
      }
      // Вариант 3: Одиночное обновление канала { channel_id: '...', ... }
      else if (typeof data === 'object') {
        if (data.channel_id) {
          nextChannels[data.channel_id] = {
            ...data,
            engineering_value: data.engineering_value !== undefined ? data.engineering_value : data.value,
          };
          hasChanges = true;
        } else if (data.data && Array.isArray(data.data)) {
          for (const ch of data.data) {
            if (ch && ch.channel_id) {
              nextChannels[ch.channel_id] = {
                ...ch,
                engineering_value: ch.engineering_value !== undefined ? ch.engineering_value : ch.value,
              };
              hasChanges = true;
            }
          }
        }
      }

      if (!hasChanges && timestamp === state.lastPollTimestamp) {
        return state;
      }

      return {
        channels: nextChannels,
        devices: nextDevices,
        lastPollTimestamp: timestamp,
      };
    });
  },

  /**
   * Сброс состояния хранилища.
   */
  reset: () => {
    set({
      isConnected: false,
      channels: {},
      devices: {},
      lastPollTimestamp: null,
    });
  },
}));

/**
 * Селектор для атомарной подписки на конкретный канал по ID:
 * const channel = useChannelTelemetry('ai_pipe_pressure');
 * 
 * @param {string} channelId
 * @returns {any}
 */
export const useChannelTelemetry = (channelId) => {
  return useTelemetryStore((state) => state.channels[channelId]);
};

/**
 * Селектор для атомарной подписки на статус устройства по ID:
 * const deviceState = useDeviceState('io_module_combo_01');
 * 
 * @param {string} deviceId
 * @returns {any}
 */
export const useDeviceState = (deviceId) => {
  return useTelemetryStore((state) => state.devices[deviceId]);
};
