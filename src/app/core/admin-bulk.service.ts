import { Injectable, inject } from '@angular/core';
import { AdminCatalogService } from './admin-catalog.service';
import { CATALOG_BUCKET, supabase } from './supabase.client';

export interface BulkResult {
  deleted: number;
  skipped: { name: string; reason: string }[];
  error?: string;
}

/** Texto para mostrar al terminar una eliminación en lote. */
export function describeBulkResult(result: BulkResult, noun: 'producto' | 'categoría'): string {
  const plural = noun === 'producto' ? 'productos' : 'categorías';
  const parts: string[] = [];

  if (result.deleted > 0) {
    parts.push(`Se ${result.deleted === 1 ? 'eliminó 1' : `eliminaron ${result.deleted}`} ${result.deleted === 1 ? noun : plural}.`);
  }
  if (result.skipped.length > 0) {
    const list = result.skipped.map((item) => `${item.name} (${item.reason})`).join(', ');
    parts.push(`No se eliminó: ${list}.`);
  }
  if (result.error) {
    parts.push(result.error);
  }
  return parts.length > 0 ? parts.join(' ') : 'No se eliminó nada.';
}

@Injectable({ providedIn: 'root' })
export class AdminBulkService {
  private readonly catalog = inject(AdminCatalogService);

  async deleteProducts(ids: number[]): Promise<BulkResult> {
    if (ids.length === 0) return { deleted: 0, skipped: [] };

    const names = new Map(this.catalog.products().map((product) => [product.id, product.name]));

    try {
      const imagePaths = await this.imagePaths('products', ids);

      const { data, error } = await supabase.from('products').delete().in('id', ids).select('id');
      if (error) {
        console.error('Error al eliminar productos:', error);
        return { deleted: 0, skipped: [], error: 'No se pudieron eliminar. Inténtalo de nuevo.' };
      }

      const deletedIds = new Set(((data ?? []) as { id: number }[]).map((row) => row.id));
      await this.removeFiles(
        ids.filter((id) => deletedIds.has(id)).flatMap((id) => imagePaths.get(id) ?? []),
      );
      await this.catalog.load();

      const skipped = ids
        .filter((id) => !deletedIds.has(id))
        .map((id) => ({ name: names.get(id) ?? 'Producto', reason: 'no se pudo eliminar' }));
      return { deleted: deletedIds.size, skipped };
    } catch (error) {
      console.error('Error al eliminar productos:', error);
      await this.catalog.load();
      return { deleted: 0, skipped: [], error: 'No se pudieron eliminar. Inténtalo de nuevo.' };
    }
  }

  async deleteCategories(ids: number[]): Promise<BulkResult> {
    if (ids.length === 0) return { deleted: 0, skipped: [] };

    const categories = this.catalog.categories();
    const names = new Map(categories.map((category) => [category.id, category.name]));
    const parentOf = new Map(categories.map((category) => [category.id, category.parentId]));
    const isSub = (id: number): boolean => parentOf.get(id) != null;

    const productCount = new Map<number, number>();
    for (const product of this.catalog.products()) {
      productCount.set(product.categoryId, (productCount.get(product.categoryId) ?? 0) + 1);
    }

    // Subcategorías primero: una principal solo se puede borrar si todas sus subcategorías también.
    const ordered = [...ids].sort((a, b) => Number(isSub(b)) - Number(isSub(a)));
    const deletable = new Set<number>();
    const skipped: { name: string; reason: string }[] = [];

    for (const id of ordered) {
      const name = names.get(id) ?? 'Categoría';
      const products = productCount.get(id) ?? 0;
      const pendingChildren = categories.filter(
        (category) => category.parentId === id && !deletable.has(category.id),
      );

      if (products > 0) {
        skipped.push({ name, reason: `tiene ${products} ${products === 1 ? 'producto' : 'productos'}` });
      } else if (pendingChildren.length > 0) {
        skipped.push({ name, reason: 'tiene subcategorías que no se eliminan' });
      } else {
        deletable.add(id);
      }
    }

    if (deletable.size === 0) return { deleted: 0, skipped };

    try {
      const imagePaths = await this.imagePaths('categories', [...deletable]);
      const subIds = [...deletable].filter(isSub);
      const topIds = [...deletable].filter((id) => !isSub(id));
      const deletedIds: number[] = [];

      for (const group of [subIds, topIds]) {
        if (group.length === 0) continue;

        const { data, error } = await supabase.from('categories').delete().in('id', group).select('id');
        if (error) {
          console.error('Error al eliminar categorías:', error);
          await this.removeFiles(deletedIds.flatMap((id) => imagePaths.get(id) ?? []));
          await this.catalog.load();
          return {
            deleted: deletedIds.length,
            skipped,
            error: 'Ocurrió un error al eliminar. Revisa la lista.',
          };
        }
        deletedIds.push(...((data ?? []) as { id: number }[]).map((row) => row.id));
      }

      await this.removeFiles(deletedIds.flatMap((id) => imagePaths.get(id) ?? []));
      await this.catalog.load();
      return { deleted: deletedIds.length, skipped };
    } catch (error) {
      console.error('Error al eliminar categorías:', error);
      await this.catalog.load();
      return { deleted: 0, skipped, error: 'No se pudieron eliminar. Inténtalo de nuevo.' };
    }
  }

  /** Rutas de las fotos de un grupo de registros, por id. */
  private async imagePaths(table: 'products' | 'categories', ids: number[]): Promise<Map<number, string>> {
    const result = new Map<number, string>();
    const { data } = await supabase.from(table).select('id, image_path').in('id', ids);

    for (const row of (data ?? []) as unknown as { id: number; image_path: string | null }[]) {
      if (row.image_path) result.set(row.id, row.image_path);
    }
    return result;
  }

  private async removeFiles(paths: string[]): Promise<void> {
    if (paths.length === 0) return;

    const { error } = await supabase.storage.from(CATALOG_BUCKET).remove(paths);
    if (error) {
      console.error('No se pudieron borrar algunas fotos:', error);
    }
  }
}