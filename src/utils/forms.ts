/** Retire les espaces en début et fin de chaque texte d'un formulaire. */
export function trimFormValues<T extends Record<string, unknown>>(values: T): T {
  const trimmed = { ...values };
  for (const key of Object.keys(trimmed) as Array<keyof T>) {
    const value = trimmed[key];
    if (typeof value === "string") trimmed[key] = value.trim() as T[keyof T];
  }
  return trimmed;
}

/**
 * Place le curseur sur le premier champ invalide et le fait défiler à l'écran
 * (consigne : focus, défilement et message à côté du champ).
 */
export function focusFirstInvalid(form: HTMLElement | null) {
  const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!field) return;
  field.scrollIntoView({ behavior: "smooth", block: "center" });
  field.focus({ preventScroll: true });
}
