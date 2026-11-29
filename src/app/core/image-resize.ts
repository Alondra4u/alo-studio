const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024; // límite del almacén
const MAX_SIDE = 1000;

export class ImageError extends Error {}

/**
 * Recorta la imagen al centro en formato cuadrado, la reduce y la convierte a JPG,
 * que es como se muestra en la tienda.
 */
export async function prepareProductImage(file: File): Promise<Blob> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new ImageError('Usa una imagen JPG, PNG o WebP.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new ImageError('La imagen pesa más de 15 MB. Elige una más ligera.');
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImageError('No se pudo leer la imagen. Prueba con otra.');
  }

  const side = Math.min(bitmap.width, bitmap.height);
  const output = Math.min(side, MAX_SIDE);

  const canvas = document.createElement('canvas');
  canvas.width = output;
  canvas.height = output;

  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    throw new ImageError('Tu navegador no pudo procesar la imagen.');
  }

  // Fondo blanco, por si la imagen tiene partes transparentes.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, output, output);
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    output,
    output,
  );
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.85);
  });

  if (!blob) {
    throw new ImageError('No se pudo preparar la imagen.');
  }
  if (blob.size > MAX_OUTPUT_BYTES) {
    throw new ImageError('La imagen sigue siendo muy pesada. Prueba con otra.');
  }
  return blob;
}

/** Convierte la imagen ya preparada en una dirección que se puede mostrar en la vista previa. */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new ImageError('No se pudo mostrar la vista previa.'));
    reader.readAsDataURL(blob);
  });
}