/**
 * Утилита для скачивания произвольных данных в виде JSON-файла в браузере.
 */
export function downloadJsonFile(data: unknown, filename: string): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return;
    }
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
