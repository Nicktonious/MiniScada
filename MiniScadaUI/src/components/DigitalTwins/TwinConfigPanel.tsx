import { useJsonImportToolbar } from '../../hooks/useJsonImportToolbar';
import { parseDigitalTwinsJsonPayload, type IDigitalTwin } from '../../types/digitalTwin';
import { ActionToolbarLayout } from '../layout';
import { AlertBanner, Button, Checkbox, JsonFileUploadButton } from '../ui';

export interface TwinConfigPanelProps {
    readonly twinsCount: number;
    readonly onImportTwins: (
        imported: readonly IDigitalTwin[],
        replace: boolean,
    ) => Promise<void> | void;
    readonly onExportAllTwins: () => void;
    readonly onCreateNewTwin: () => void;
}

export function TwinConfigPanel({
    twinsCount,
    onImportTwins,
    onExportAllTwins,
    onCreateNewTwin,
}: TwinConfigPanelProps) {
    const {
        replaceModeId,
        replaceOnImport,
        setReplaceOnImport,
        isImporting,
        feedback,
        clearFeedback,
        handleFilesSelected,
    } = useJsonImportToolbar<IDigitalTwin>({
        parseFn: parseDigitalTwinsJsonPayload,
        onSave: async (items, replace) => {
            await onImportTwins(items, replace);
        },
        entityName: 'цифровых двойников',
    });

    const leftSlot = (
        <>
            <Button
                variant="primary"
                onClick={onCreateNewTwin}
            >
                + Создать двойник
            </Button>

            <JsonFileUploadButton
                variant="ghost"
                title="Импортировать JSON-файлы цифровых двойников"
                disabled={isImporting}
                onBeforeOpen={clearFeedback}
                onFilesSelected={handleFilesSelected}
            >
                Импорт / Открыть JSON…
            </JsonFileUploadButton>

            <Button
                variant="secondary"
                onClick={onExportAllTwins}
                disabled={twinsCount === 0 || isImporting}
                title="Скачать текущие конфигурации всех двойников в JSON-файл"
            >
                Скачать JSON
            </Button>
        </>
    );

    const rightSlot = (
        <Checkbox
            id={replaceModeId}
            label="Заменять существующий реестр при импорте"
            checked={replaceOnImport}
            onChange={(e) => setReplaceOnImport(e.target.checked)}
            disabled={isImporting}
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

export default TwinConfigPanel;
