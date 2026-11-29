import { CATALOG_BUCKET, supabase } from './supabase.client';

/** Sube una foto con un nombre único, para que nadie vea una versión anterior guardada. */
export async function uploadCatalogImage(
  folder: 'products' | 'categories',
  slug: string,
  image: Blob,
): Promise<string | null> {
  const path = `${folder}/${slug}-${Date.now()}.jpg`;

  const { error } = await supabase.storage.from(CATALOG_BUCKET).upload(path, image, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  });

  if (error) {
    console.error('Error al subir la foto:', error);
    return null;
  }
  return path;
}

/** Borra una foto del almacén. Si falla, solo queda un archivo suelto: no es grave. */
export async function removeCatalogImage(path: string | null): Promise<void> {
  if (!path) return;

  const { error } = await supabase.storage.from(CATALOG_BUCKET).remove([path]);
  if (error) {
    console.error('No se pudo borrar la foto:', error);
  }
}