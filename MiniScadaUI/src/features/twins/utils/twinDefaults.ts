import type { IDeviceConfig } from '../../../types';
import {
    DEFAULT_TWIN_TYPE,
    type IDigitalTwin,
} from '../../../types/digitalTwin';

/**
 * Фабричная функция для создания черновика нового цифрового двойника по стандарту DTDL v2.0.
 */
export function createDefaultTwinDraft(
    existingTwinsCount: number,
    firstDev?: IDeviceConfig,
): IDigitalTwin {
    const firstCh = firstDev?.channels?.[0];
    const nextIdx = existingTwinsCount + 1;
    return {
        schema_version: '2.0',
        twin_id: `twin_unit_${nextIdx}`,
        name: `Технологический узел №${nextIdx}`,
        dtdl_model_id: `dtmi:miniscada:models:${DEFAULT_TWIN_TYPE};2`,
        type: DEFAULT_TWIN_TYPE,
        description: 'Сложное составное устройство',
        properties: {
            desired: {
                location: { value: 'Цех №1', schema: 'string' },
            },
            reported: {
                location: { value: 'Цех №1', schema: 'string' },
            },
        },
        telemetry:
            firstDev && firstCh
                ? [
                      {
                          name: firstCh.channel_id,
                          label: firstCh.alias || firstCh.name,
                          schema: firstCh.channel_id.startsWith('di_') ? 'boolean' : 'double',
                          binding: {
                              device_id: firstDev.device_id,
                              channel_id: firstCh.channel_id,
                          },
                      },
                  ]
                : [],
        components: {},
        relationships: [],
    };
}
