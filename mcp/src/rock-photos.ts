// Stands in for src/components/stone-balance/naturalImages.ts in the preview bundle (build.mjs swaps it): the same
// question ("is this photo ready?"), answered from pictures loaded before drawing instead of from the website.
const ready = new Map<string, HTMLImageElement>();

export const naturalImage = (src: string): HTMLImageElement | null => ready.get(src) ?? null;

export async function loadPhotos(photos: Record<string, string>): Promise<void> {
  await Promise.all(
    Object.entries(photos).map(async ([src, base64]) => {
      const img = new Image();
      img.src = `data:image/webp;base64,${base64}`;
      await img.decode();
      ready.set(src, img);
    }),
  );
}
