import { Injectable, inject } from '@angular/core';
import { AdminCatalogService } from './admin-catalog.service';
import { ImageChange, SaveResult } from './admin-product.service';
import { removeCatalogImage, uploadCatalogImage } from './catalog-storage';
import {
  CATEGORY_DETAIL_COLUMNS,
  CategoryDetailRow,
  CategoryForm,
  categoryFormFromRow,
} from './category-form';
import { supabase } from './supabase.client';

export type LoadCategoryResult =
  | { status: 'ok'; form: CategoryForm; imagePath: string | null }
  | { status: 'notfound' }
  | { status: 'error' };

function describeError(error: { code?: string }): string {
  switch (error.code) {
    case '23505':
      return 'Ya existe otra categoría con ese enlace. Cambia el campo "Enlace".';
    case '23503':
      return 'No se puede completar: la categoría tiene productos o subcategorías.';
    case '42501':
      return 'No tienes permiso para hacer este cambio. Cierra sesión y vuelve a entrar.';
    default:
      return 'No se pudo guardar. Inténtalo de nuevo.';
  }
}

const PHOTO_ERROR = 'No se pudo subir la foto. Inténtalo de nuevo o guarda la categoría sin foto.';

@Injectable({ providedIn: 'root' })
export class AdminCategoryService {
  private readonly catalog = inject(AdminCatalogService);

  async get(id: number): Promise<LoadCategoryResult> {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select(CATEGORY_DETAIL_COLUMNS)
        .eq('id', id)
        .maybeSingle();

      if (error) {
        console.error('Error al cargar la categoría:', error);
        return { status: 'error' };
      }
      if (!data) {
        return { status: 'notfound' };
      }

      const row = data as unknown as CategoryDetailRow;
      return { status: 'ok', form: categoryFormFromRow(row), imagePath: row.image_path };
    } catch (error) {
      console.error('Error al cargar la categoría:', error);
      return { status: 'error' };
    }
  }

  async create(form: CategoryForm, newImage: Blob | null): Promise<SaveResult> {
    const parentError = this.checkParent(null, form.parentId);
    if (parentError) return { ok: false, message: parentError };

    let uploaded: string | null = null;

    try {
      if (newImage) {
        uploaded = await uploadCatalogImage('categories', form.slug, newImage);
        if (!uploaded) return { ok: false, message: PHOTO_ERROR };
      }

      const { data, error } = await supabase
        .from('categories')
        .insert({
          name: form.name.trim(),
          slug: form.slug,
          parent_id: form.parentId,
          is_active: form.isActive,
          image_path: uploaded,
          sort_order: this.nextSortOrder(form.parentId),
        })
        .select('id');

      if (error || !data || data.length === 0) {
        console.error('Error al crear la categoría:', error);
        await removeCatalogImage(uploaded);
        return { ok: false, message: describeError(error ?? { code: '42501' }) };
      }

      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al crear la categoría:', error);
      await removeCatalogImage(uploaded);
      return { ok: false, message: describeError({}) };
    }
  }

  async update(id: number, form: CategoryForm, change: ImageChange): Promise<SaveResult> {
    const parentError = this.checkParent(id, form.parentId);
    if (parentError) return { ok: false, message: parentError };

    let uploaded: string | null = null;

    try {
      let imagePath = change.removeImage ? null : change.previousImagePath;

      if (change.newImage) {
        uploaded = await uploadCatalogImage('categories', form.slug, change.newImage);
        if (!uploaded) return { ok: false, message: PHOTO_ERROR };
        imagePath = uploaded;
      }

      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        slug: form.slug,
        parent_id: form.parentId,
        is_active: form.isActive,
        image_path: imagePath,
      };

      // Si cambia de categoría principal, pasa al final de su nueva lista.
      const existing = this.catalog.categories().find((category) => category.id === id);
      if (existing && existing.parentId !== form.parentId) {
        payload['sort_order'] = this.nextSortOrder(form.parentId);
      }

      const { data, error } = await supabase
        .from('categories')
        .update(payload)
        .eq('id', id)
        .select('id');

      // Sin error pero sin filas: la base de datos no permitió el cambio.
      if (error || !data || data.length === 0) {
        console.error('Error al guardar la categoría:', error);
        await removeCatalogImage(uploaded);
        return { ok: false, message: describeError(error ?? { code: '42501' }) };
      }

      if (change.previousImagePath && change.previousImagePath !== imagePath) {
        await removeCatalogImage(change.previousImagePath);
      }

      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al guardar la categoría:', error);
      await removeCatalogImage(uploaded);
      return { ok: false, message: describeError({}) };
    }
  }

  async remove(id: number, imagePath: string | null): Promise<SaveResult> {
    const categories = this.catalog.categories();
    const childCount = categories.filter((category) => category.parentId === id).length;
    const productCount = this.catalog.products().filter((product) => product.categoryId === id).length;

    if (childCount > 0) {
      return {
        ok: false,
        message: 'Esta categoría tiene subcategorías. Elimínalas o muévelas antes de borrarla.',
      };
    }
    if (productCount > 0) {
      return {
        ok: false,
        message: `Esta categoría tiene ${productCount} producto(s). Muévelos a otra categoría o elimínalos antes de borrarla.`,
      };
    }

    try {
      const { data, error } = await supabase.from('categories').delete().eq('id', id).select('id');

      if (error || !data || data.length === 0) {
        console.error('Error al eliminar la categoría:', error);
        return { ok: false, message: describeError(error ?? { code: '42501' }) };
      }

      await removeCatalogImage(imagePath);
      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al eliminar la categoría:', error);
      return { ok: false, message: describeError({}) };
    }
  }

  /** Muestra u oculta una categoría. Devuelve false si no se pudo guardar. */
  async setActive(id: number, isActive: boolean): Promise<boolean> {
    this.patchActive(id, isActive);

    try {
      const { data, error } = await supabase
        .from('categories')
        .update({ is_active: isActive })
        .eq('id', id)
        .select('id');

      if (error || !data || data.length === 0) {
        console.error('No se pudo actualizar la categoría:', error);
        this.patchActive(id, !isActive);
        return false;
      }
      return true;
    } catch (error) {
      console.error('No se pudo actualizar la categoría:', error);
      this.patchActive(id, !isActive);
      return false;
    }
  }

  /** Guarda el nuevo orden de un grupo de hermanas (los ids, de primera a última). */
  async reorder(orderedIds: number[]): Promise<boolean> {
    const current = this.catalog.categories();

    const changes = orderedIds
      .map((id, index) => ({ id, sortOrder: index + 1 }))
      .filter((item) => current.find((category) => category.id === item.id)?.sortOrder !== item.sortOrder);

    // Se muestra el cambio de inmediato y luego se guarda.
    this.catalog.categories.set(
      current.map((category) => {
        const change = changes.find((item) => item.id === category.id);
        return change ? { ...category, sortOrder: change.sortOrder } : category;
      }),
    );

    try {
      const results = await Promise.all(
        changes.map((item) =>
          supabase.from('categories').update({ sort_order: item.sortOrder }).eq('id', item.id).select('id'),
        ),
      );

      const failed = results.some((result) => result.error || !result.data || result.data.length === 0);
      if (failed) {
        await this.catalog.load();
        return false;
      }
      return true;
    } catch (error) {
      console.error('No se pudo cambiar el orden:', error);
      await this.catalog.load();
      return false;
    }
  }

  /** La categoría principal elegida debe existir, ser principal y no ser la misma categoría. */
  private checkParent(id: number | null, parentId: number | null): string | null {
    if (parentId === null) return null;

    const categories = this.catalog.categories();
    const parent = categories.find((category) => category.id === parentId);

    if (parentId === id || !parent || parent.parentId !== null) {
      return 'La categoría principal elegida no es válida.';
    }
    if (id !== null && categories.some((category) => category.parentId === id)) {
      return 'Esta categoría tiene subcategorías, así que no puede ser subcategoría de otra.';
    }
    return null;
  }

  private nextSortOrder(parentId: number | null): number {
    return (
      this.catalog
        .categories()
        .filter((category) => category.parentId === parentId)
        .reduce((max, category) => Math.max(max, category.sortOrder), 0) + 1
    );
  }

  private patchActive(id: number, isActive: boolean): void {
    this.catalog.categories.update((categories) =>
      categories.map((category) => (category.id === id ? { ...category, isActive } : category)),
    );
  }
}