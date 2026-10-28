/**
 * Легковесная утилита для условного объединения CSS-классов.
 */
export function cn(
  ...classes: ReadonlyArray<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(' ');
}
