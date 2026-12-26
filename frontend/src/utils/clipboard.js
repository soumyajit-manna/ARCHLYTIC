export async function copyTextToClipboard(text, clipboard = globalThis.navigator?.clipboard) {
  if (!clipboard?.writeText) {
    throw new Error('Clipboard access is unavailable.');
  }
  await clipboard.writeText(text);
}
