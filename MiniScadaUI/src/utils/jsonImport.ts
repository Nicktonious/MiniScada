export interface JsonImportResult<T> {
    readonly items: readonly T[];
    readonly errors: readonly string[];
}

/**
 * Асинхронно считывает список JSON-файлов и выполняет валидацию содержимого
 * через переданную функцию парсинга.
 */
export async function readJsonFiles<T>(
    files: readonly File[],
    parseFn: (raw: unknown) => readonly T[],
): Promise<JsonImportResult<T>> {
    const items: T[] = [];
    const errors: string[] = [];

    for (const file of files) {
        try {
            const text = await file.text();
            let raw: unknown;
            try {
                raw = JSON.parse(text);
            } catch {
                errors.push(`Файл «${file.name}» содержит синтаксическую ошибку JSON`);
                continue;
            }
            const parsed = parseFn(raw);
            if (parsed.length === 0) {
                errors.push(`Файл «${file.name}» не содержит валидных конфигураций`);
            } else {
                items.push(...parsed);
            }
        } catch (err) {
            errors.push(
                `${file.name}: ${err instanceof Error ? err.message : 'ошибка обработки файла'}`,
            );
        }
    }

    return { items, errors };
}
