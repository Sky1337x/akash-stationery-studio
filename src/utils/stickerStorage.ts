import type { SavedCustomSticker } from '../types';

export function hasDesktopStickerStorage(): boolean {
  return Boolean(window.akashDesktop?.listCustomStickers && window.akashDesktop?.saveCustomSticker);
}

export async function loadSavedStickers(): Promise<SavedCustomSticker[]> {
  if (!hasDesktopStickerStorage()) return [];
  try {
    return (await window.akashDesktop!.listCustomStickers!()) || [];
  } catch {
    return [];
  }
}

export async function persistCustomSticker(
  name: string,
  dataUrl: string
): Promise<SavedCustomSticker | null> {
  if (!hasDesktopStickerStorage()) return null;
  try {
    const res = await window.akashDesktop!.saveCustomSticker!(name, dataUrl);
    if (res?.ok && (res.item || res.sticker)) return (res.item || res.sticker) as SavedCustomSticker;
    return null;
  } catch {
    return null;
  }
}

export async function removeSavedSticker(id: string): Promise<void> {
  if (!hasDesktopStickerStorage()) return;
  try {
    await window.akashDesktop!.deleteCustomSticker?.(id);
  } catch {
    // ignore
  }
}

export async function openCustomStickersFolder(): Promise<void> {
  await window.akashDesktop?.openCustomStickersFolder?.();
}

export function hasDesktopBackgroundStorage(): boolean {
  return Boolean(
    window.akashDesktop?.listCustomBackgrounds && window.akashDesktop?.saveCustomBackground
  );
}

export async function loadSavedBackgrounds(): Promise<SavedCustomSticker[]> {
  if (!hasDesktopBackgroundStorage()) return [];
  try {
    return (await window.akashDesktop!.listCustomBackgrounds!()) || [];
  } catch {
    return [];
  }
}

export async function persistCustomBackground(
  name: string,
  dataUrl: string
): Promise<SavedCustomSticker | null> {
  if (!hasDesktopBackgroundStorage()) return null;
  try {
    const res = await window.akashDesktop!.saveCustomBackground!(name, dataUrl);
    if (res?.ok && res.item) return res.item;
    return null;
  } catch {
    return null;
  }
}

export async function removeSavedBackground(id: string): Promise<void> {
  if (!hasDesktopBackgroundStorage()) return;
  try {
    await window.akashDesktop!.deleteCustomBackground?.(id);
  } catch {
    // ignore
  }
}

export async function openCustomBackgroundsFolder(): Promise<void> {
  await window.akashDesktop?.openCustomBackgroundsFolder?.();
}
