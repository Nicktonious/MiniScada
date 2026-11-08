import { useId, useState } from 'react';
import { useJsonConfigImport } from './useJsonConfigImport';

export interface UseJsonImportToolbarOptions<T> {
    readonly parseFn: (rawData: unknown) => readonly T[];
    readonly onSave: (items: readonly T[], replace: boolean) => Promise<void>;
    readonly entityName: string;
}

/**
 * Хук для унификации стейта и логики панелей импорта JSON-конфигураций.
 * Инкапсулирует состояние чекбокса режима замены, генерацию ID и интеграцию с `useJsonConfigImport`.
 */
export function useJsonImportToolbar<T>({
    parseFn,
    onSave,
    entityName,
}: UseJsonImportToolbarOptions<T>) {
    const replaceModeId = useId();
    const [replaceOnImport, setReplaceOnImport] = useState(false);

    const { isImporting, feedback, importFiles, clearFeedback } = useJsonConfigImport<T>({
        parseFn,
        onSave,
        entityName,
    });

    const handleFilesSelected = async (files: readonly File[]) => {
        await importFiles(files, replaceOnImport);
    };

    return {
        replaceModeId,
        replaceOnImport,
        setReplaceOnImport,
        isImporting,
        feedback,
        clearFeedback,
        handleFilesSelected,
    };
}
