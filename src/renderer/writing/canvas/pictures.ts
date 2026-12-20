const files = import.meta.glob<string>('./assets/*.webp', { query: '?url', import: 'default', eager: true });
/** Copies without the private artwork offer no paintings. */
export const hasPaintings = Object.keys(files).length > 0;

/** The small picture of a scene, for choosing it. */
export const preview = (name: string) => files[`./assets/gallery-${name}.webp`];

/** The large picture above a finished piece. */
export const cover = (name: string) => files[`./assets/cover-${name}.webp`];

/** Gives back the memory of used sheets and pictures at once, instead of whenever the browser next tidies up. */
export function forget(...used: unknown[]) {
  for (const item of used) {
    if (item instanceof HTMLCanvasElement) item.width = item.height = 0;
    else if (item instanceof ImageBitmap) item.close();
  }
}

/** A decoded picture whose memory is ours to give back. The browser keeps that of an image element for as long as it likes. */
export async function picture(name: string) {
  const element = new Image();
  await new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = () => reject(new Error(`The picture ${name} could not be read.`));
    element.src = files[`./assets/${name}.webp`]!;
  });
  const bitmap = await createImageBitmap(element);
  element.removeAttribute('src');
  return bitmap;
}
