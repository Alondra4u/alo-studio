import { Injectable, signal } from '@angular/core';
import { AdminCategory, AdminProduct } from '../models/admin';
import { PersonalizationType, ProductStatus } from '../models/product';
import { publicImageUrl, supabase } from './supabase.client';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  image_path: string | null;
  sort_order: number;
  is_active: boolean;
}

interface ProductRow {
  id: number;
  slug: string;
  category_id: number;
  name: string;
  price: number | string;
  wholesale_price: number | string | null;
  wholesale_min_qty: number | null;
  status: ProductStatus;
  image_path: string | null;
  is_active: boolean;
  is_featured: boolean;
  personalization_type: PersonalizationType;
}

const CATEGORY_COLUMNS = 'id, name, slug, parent_id, image_path, sort_order, is_active';
const PRODUCT_COLUMNS =
  'id, slug, category_id, name, price, wholesale_price, wholesale_min_qty, status, ' +
  'image_path, is_active, is_featured, personalization_type';

function toCategory(row: CategoryRow): AdminCategory {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parent_id,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    imageUrl: publicImageUrl(row.image_path),
  };
}

function toProduct(row: ProductRow): AdminProduct {
  return {
    id: row.id,
    slug: row.slug,
    categoryId: row.category_id,
    name: row.name,
    price: Number(row.price),
    wholesalePrice: row.wholesale_price === null ? null : Number(row.wholesale_price),
    wholesaleMinQty: row.wholesale_min_qty,
    status: row.status,
    isActive: row.is_active,
    featured: row.is_featured,
    personalizationType: row.personalization_type,
    imageUrl: publicImageUrl(row.image_path),
  };
}

/** Datos del panel: incluye productos y categorías ocultos (solo la administradora puede verlos). */
@Injectable({ providedIn: 'root' })
export class AdminCatalogService {
  readonly state = signal<LoadState>('idle');
  readonly categories = signal<AdminCategory[]>([]);
  readonly products = signal<AdminProduct[]>([]);

  async load(): Promise<void> {
    // Si ya hay datos se refrescan sin mostrar la pantalla de carga.
    if (this.state() !== 'ready') {
      this.state.set('loading');
    }

    try {
      const [categoriesResult, productsResult] = await Promise.all([
        supabase.from('categories').select(CATEGORY_COLUMNS).order('sort_order'),
        supabase.from('products').select(PRODUCT_COLUMNS).order('id'),
      ]);

      if (categoriesResult.error || productsResult.error) {
        console.error('Error al cargar el panel:', categoriesResult.error ?? productsResult.error);
        this.state.set('error');
        return;
      }

      this.categories.set(((categoriesResult.data ?? []) as unknown as CategoryRow[]).map(toCategory));
      this.products.set(((productsResult.data ?? []) as unknown as ProductRow[]).map(toProduct));
      this.state.set('ready');
    } catch (error) {
      console.error('Error al cargar el panel:', error);
      this.state.set('error');
    }
  }

  /** Muestra u oculta un producto en la tienda. Devuelve false si no se pudo guardar. */
  async setProductActive(productId: number, isActive: boolean): Promise<boolean> {
    this.patchProduct(productId, isActive);

    try {
      const { data, error } = await supabase
        .from('products')
        .update({ is_active: isActive })
        .eq('id', productId)
        .select('id');

      // Sin error pero sin filas: la base de datos no permitió el cambio.
      if (error || !data || data.length === 0) {
        console.error('No se pudo actualizar el producto:', error);
        this.patchProduct(productId, !isActive);
        return false;
      }
      return true;
    } catch (error) {
      console.error('No se pudo actualizar el producto:', error);
      this.patchProduct(productId, !isActive);
      return false;
    }
  }

  private patchProduct(productId: number, isActive: boolean): void {
    this.products.update((products) =>
      products.map((product) => (product.id === productId ? { ...product, isActive } : product)),
    );
  }
}
