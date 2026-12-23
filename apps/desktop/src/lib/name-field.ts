/* The keys of an inline field for a name: Enter confirms, Escape cancels.

   While an input method is composing, as for Japanese, both keys belong to it: Enter
   accepts the conversion, Escape takes it back. Browsers say so with `isComposing`.
   WebKit, which is the web view on macOS, ends the composition before it reports the
   Enter that did it, so there only the key code 229 tells. */

export function nameKey(
  e: KeyboardEvent & { currentTarget: HTMLInputElement },
  confirm: (name: string) => void,
  cancel: () => void,
) {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === "Enter") confirm(e.currentTarget.value);
  else if (e.key === "Escape") cancel();
}
