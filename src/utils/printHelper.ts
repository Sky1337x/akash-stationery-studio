export function isWindowsDesktopApp(): boolean {
  return typeof window !== 'undefined' && window.akashDesktop?.platform === 'win32';
}

export async function printImageDataUrl(
  dataUrl: string,
  filenamePrefix: string,
  webFallback: () => void
): Promise<void> {
  if (isWindowsDesktopApp() && window.akashDesktop) {
    const res = await window.akashDesktop.openLegacyWindowsPrint(dataUrl, filenamePrefix);
    if (!res?.ok) {
      throw new Error(res?.error || 'Failed to open Windows Print Pictures dialog.');
    }
    return;
  }
  webFallback();
}
