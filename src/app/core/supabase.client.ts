import { createClient } from '@supabase/supabase-js';
import { SUPABASE_CONFIG } from './supabase.config';

export const supabase = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.key);

export const CATALOG_BUCKET = 'catalog';

/** Convierte la ruta guardada en la base de datos en la dirección pública de la foto. */
export function publicImageUrl(path: string | null): string | null {
  if (!path) return null;
  return supabase.storage.from(CATALOG_BUCKET).getPublicUrl(path).data.publicUrl;
}