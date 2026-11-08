import type { IDeviceConfig } from '../types';
import type { IDigitalTwin } from '../types/digitalTwin';

/**
 * Фабричная функция для создания черновика нового цифрового двойника по умолчанию.
 */
export function createDefaultTwinDraft(
    existingTwinsCount: number,
    firstDev?: IDeviceConfig,
): IDigitalTwin {
    const firstCh = firstDev?.channels?.[0];
    const nextIdx = existingTwinsCount + 1;
    return {
        schema_version: '1.0',
        twin_id: `twin_unit_${nextIdx}`,
        name: `Технологический узел №${nextIdx}`,
        type: 'equipment',
        description: 'Сложное составное устройство',
        properties: {
            location: 'Цех №1',
        },
        channels:
            firstDev && firstCh
                ? [
                      {
                          role: firstCh.channel_id,
                          device_id: firstDev.device_id,
                          channel_id: firstCh.channel_id,
                          label: firstCh.alias || firstCh.name,
                          meta: { group: 'Основная' },
                      },
                  ]
                : [],
        relations: [],
    };
}
