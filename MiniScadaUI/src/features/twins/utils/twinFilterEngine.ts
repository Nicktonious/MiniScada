import { FILTER_ALL } from '../../../constants/filters.ts';
import {
    FilterEngine,
    SelectCriteria,
    TextSearchCriteria,
} from '../../../utils/filtering/index.ts';
import {
    TWIN_TYPE_LABELS,
    type IDigitalTwin,
} from '../../../types/digitalTwin.ts';

/**
 * Создает экземпляр ООП-движка фильтрации для списка цифровых двойников.
 */
export function createTwinFilterEngine(): FilterEngine<IDigitalTwin> {
    const engine = new FilterEngine<IDigitalTwin>();

    engine.register(
        new TextSearchCriteria<IDigitalTwin>(
            'search',
            'Поиск двойников',
            (twin) => [
                twin.name,
                twin.twin_id,
                twin.dtdl_model_id,
                twin.description,
                ...(twin.telemetry || []).flatMap((t) => [
                    t.name,
                    t.binding.device_id,
                    t.binding.channel_id,
                    t.label,
                ]),
            ],
            'Поиск по ID, названию, модели или каналу двойника…',
        ),
    );

    engine.register(
        new SelectCriteria<IDigitalTwin, string>(
            'twinType',
            'Тип оборудования',
            [
                { value: FILTER_ALL, label: 'Все типы' },
                ...Object.entries(TWIN_TYPE_LABELS).map(([key, label]) => ({
                    value: key,
                    label,
                })),
            ],
            (twin) => twin.type || FILTER_ALL,
            FILTER_ALL,
        ),
    );

    return engine;
}
