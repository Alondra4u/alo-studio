import { Injectable, inject } from '@angular/core';
import { AdminCatalogService } from './admin-catalog.service';
import {
  PRODUCT_DETAIL_COLUMNS,
  ProductDetailRow,
  ProductForm,
  formFromRow,
  toPayload,
} from './product-form';
import { CATALOG_BUCKET, supabase } from './supabase.client';

export type LoadProductResult =
  | { status: 'ok'; form: ProductForm; imagePath: string | null }
  | { status: 'notfound' }
  | { status: 'error' };

export interface SaveResult {
  ok: boolean;
  message?: string;
}

/** Qué pasó con la foto en el formulario. */
export interface ImageChange {
  newImage: Blob | null;
  removeImage: boolean;
  previousImagePath: string | null;
}

function describeError(error: { code?: string }): string {
  switch (error.code) {
    case '23505':
      return 'Ya existe otro producto con ese enlace. Cambia el campo "Enlace".';
    case '23514':
      return 'Algún dato no cumple las reglas de la base de datos. Revisa el mayoreo y la personalización.';
    case '23503':
      return 'La categoría elegida no existe.';
    case '42501':
      return 'No tienes permiso para hacer este cambio. Cierra sesión y vuelve a entrar.';
    default:
      return 'No se pudo guardar. Inténtalo de nuevo.';
  }
}

const PHOTO_ERROR = 'No se pudo subir la foto. Inténtalo de nuevo o guarda el producto sin foto.';

@Injectable({ providedIn: 'root' })
export class AdminProductService {
  private readonly catalog = inject(AdminCatalogService);

  async get(id: number): Promise<LoadProductResult> {
    try {
      const { data, error } = await supabase
        .from('products')
        .select(`${PRODUCT_DETAIL_COLUMNS}, image_path`)
        .eq('id', id)
        .maybeSingle();

      if (error) {
        console.error('Error al cargar el producto:', error);
        return { status: 'error' };
      }
      if (!data) {
        return { status: 'notfound' };
      }

      const row = data as unknown as ProductDetailRow & { image_path: string | null };
      return { status: 'ok', form: formFromRow(row), imagePath: row.image_path };
    } catch (error) {
      console.error('Error al cargar el producto:', error);
      return { status: 'error' };
    }
  }

  async create(form: ProductForm, newImage: Blob | null): Promise<SaveResult> {
    let uploaded: string | null = null;

    try {
      if (newImage) {
        uploaded = await this.uploadImage(form.slug, newImage);
        if (!uploaded) return { ok: false, message: PHOTO_ERROR };
      }

      const { data, error } = await supabase
        .from('products')
        .insert({ ...toPayload(form), image_path: uploaded })
        .select('id');

      if (error || !data || data.length === 0) {
        console.error('Error al crear el producto:', error);
        await this.removeImageFile(uploaded);
        return { ok: false, message: describeError(error ?? { code: '42501' }) };
      }

      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al crear el producto:', error);
      await this.removeImageFile(uploaded);
      return { ok: false, message: describeError({}) };
    }
  }

  async update(id: number, form: ProductForm, change: ImageChange): Promise<SaveResult> {
    let uploaded: string | null = null;

    try {
      let imagePath = change.removeImage ? null : change.previousImagePath;

      if (change.newImage) {
        uploaded = await this.uploadImage(form.slug, change.newImage);
        if (!uploaded) return { ok: false, message: PHOTO_ERROR };
        imagePath = uploaded;
      }

      const { data, error } = await supabase
        .from('products')
        .update({ ...toPayload(form), image_path: imagePath })
        .eq('id', id)
        .select('id');

      // Sin error pero sin filas: la base de datos no permitió el cambio.
      if (error || !data || data.length === 0) {
        console.error('Error al guardar el producto:', error);
        await this.removeImageFile(uploaded);
        return { ok: false, message: describeError(error ?? { code: '42501' }) };
      }

      // Ya guardado: se borra la foto anterior si dejó de usarse.
      if (change.previousImagePath && change.previousImagePath !== imagePath) {
        await this.removeImageFile(change.previousImagePath);
      }

      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al guardar el producto:', error);
      await this.removeImageFile(uploaded);
      return { ok: false, message: describeError({}) };
    }
  }

  async remove(id: number, imagePath: string | null): Promise<SaveResult> {
    try {
      const { data, error } = await supabase.from('products').delete().eq('id', id).select('id');

      if (error || !data || data.length === 0) {
        console.error('Error al eliminar el producto:', error);
        return { ok: false, message: describeError(error ?? { code: '42501' }) };
      }

      await this.removeImageFile(imagePath);
      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al eliminar el producto:', error);
      return { ok: false, message: describeError({}) };
    }
  }

  /** Sube la foto con un nombre único, para que nadie vea una versión anterior guardada. */
  private async uploadImage(slug: string, image: Blob): Promise<string | null> {
    const path = `products/${slug}-${Date.now()}.jpg`;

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
  private async removeImageFile(path: string | null): Promise<void> {
    if (!path) return;

    const { error } = await supabase.storage.from(CATALOG_BUCKET).remove([path]);
    if (error) {
      console.error('No se pudo borrar la foto anterior:', error);
    }
  }
}