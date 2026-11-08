import { useCallback, useState } from 'react';
import { readJsonFiles } from '../utils/jsonImport';

export interface IConfigImportFeedback {
    readonly type: 'success' | 'error';
    readonly message: string;
}

export interface UseJsonConfigImportOptions<T> {
    readonly parseFn: (raw: unknown) => readonly T[];
    readonly onSave: (items: readonly T[], replace: boolean) => Promise<void>;
    readonly entityName: string;
}

export function useJsonConfigImport<T>({
    parseFn,
    onSave,
    entityName,
}: UseJsonConfigImportOptions<T>) {
    const [isImporting, setIsImporting] = useState(false);
    const [feedback, setFeedback] = useState<IConfigFeedbackState | null>(null);

    const importFiles = useCallback(
        async (files: readonly File[], replace: boolean) => {
            if (!files.length) return;
            setIsImporting(true);
            setFeedback(null);

            try {
                const { items, errors } = await readJsonFiles(files, parseFn);
                if (items.length === 0) {
                    const errorMsg =
                        errors.length > 0
                            ? errors.join('; ')
                            : 'Не удалось прочитать ни одной конфигурации';
                    setFeedback({ type: 'error', message: errorMsg });
                    return;
                }

                await onSave(items, replace);

                const errorsSuffix = errors.length > 0 ? ` (пропущено с ошибками: ${errors.length})` : '';
                const replaceSuffix = replace ? 'список заменен' : 'добавлено/обновлено';
                setFeedback({
                    type: 'success',
                    message: `Загружено ${entityName}: ${items.length} шт. (${replaceSuffix})${errorsSuffix}`,
                });
            } catch (err) {
                setFeedback({
                    type: 'error',
                    message:
                        err instanceof Error ? err.message : 'Ошибка при сохранении конфигураций',
                });
            } finally {
                setIsImporting(false);
            }
        },
        [parseFn, onSave, entityName],
    );

    const clearFeedback = useCallback(() => setFeedback(null), []);

    return {
        isImporting,
        feedback,
        importFiles,
        clearFeedback,
    };
}

export type IConfigFeedbackState = IConfigImportFeedback;
