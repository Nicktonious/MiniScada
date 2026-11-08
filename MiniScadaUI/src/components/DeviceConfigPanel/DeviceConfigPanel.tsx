import { useId } from 'react';
import { useJsonImportToolbar } from '../../hooks/useJsonImportToolbar';
import { useDeviceConfigStore } from '../../store/useDeviceConfigStore';
import type { IDeviceConfig } from '../../types';
import { parseUploadedDeviceConfigs } from '../../utils/deviceAdapter';
import { ActionToolbarLayout } from '../layout';
import { AlertBanner, Checkbox, JsonFileUploadButton } from '../ui';

export interface IDeviceConfigPanelProps {
    readonly hideDisabled: boolean;
    readonly onHideDisabledChange: (hide: boolean) => void;
}

/**
 * Компактная панель импорта JSON-конфигураций и фильтрации видимости на вкладке «Устройства».
 */
export function DeviceConfigPanel({
    hideDisabled,
    onHideDisabledChange,
}: IDeviceConfigPanelProps) {
    const importConfigs = useDeviceConfigStore((state) => state.importConfigs);
    const hideDisabledId = useId();

    const {
        replaceModeId,
        replaceOnImport,
        setReplaceOnImport,
        isImporting,
        feedback,
        clearFeedback,
        handleFilesSelected,
    } = useJsonImportToolbar<IDeviceConfig>({
        parseFn: parseUploadedDeviceConfigs,
        onSave: async (items, replace) => {
            await importConfigs(items, replace);
        },
        entityName: 'конфигураций устройств',
    });

    const leftSlot = (
        <>
            <JsonFileUploadButton
                variant="primary"
                disabled={isImporting}
                onBeforeOpen={clearFeedback}
                onFilesSelected={handleFilesSelected}
            >
                Импорт / Открыть JSON…
            </JsonFileUploadButton>

            <Checkbox
                id={replaceModeId}
                label="Заменить текущий список при открытии"
                checked={replaceOnImport}
                onChange={(e) => setReplaceOnImport(e.target.checked)}
                disabled={isImporting}
            />
        </>
    );

    const rightSlot = (
        <Checkbox
            id={hideDisabledId}
            label="Скрывать выключенные устройства"
            checked={hideDisabled}
            onChange={(e) => onHideDisabledChange(e.target.checked)}
        />
    );

    const banner = feedback ? (
        <AlertBanner
            variant={feedback.type}
            onDismiss={clearFeedback}
        >
            {feedback.message}
        </AlertBanner>
    ) : null;

    return (
        <ActionToolbarLayout
            leftSlot={leftSlot}
            rightSlot={rightSlot}
            banner={banner}
        />
    );
}

export default DeviceConfigPanel;
