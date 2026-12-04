import { Injectable, computed, signal } from '@angular/core';
import { Category } from '../models/category';
import { PersonalizationType, Product, ProductStatus, ProductVariant } from '../models/product';
import { publicImageUrl, supabase } from './supabase.client';

type LoadStatus = 'loading' | 'ready' | 'error';

interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  image_path: string | null;
}

interface ProductRow {
  id: number;
  category_id: number;
  slug: string;
  name: string;
  description: string;
  price: number | string;
  wholesale_price: number | string | null;
  wholesale_min_qty: number | null;
  price_tiers: { min_qty: number; price: number }[] | null;
  status: ProductStatus;
  image_path: string | null;
  colors: string[] | null;
  is_featured: boolean;
  personalization_type: PersonalizationType;
  personalization_label: string | null;
  personalization_max_length: number | null;
  variants: ProductVariant[] | null;
}

// Se piden columnas concretas (no "*") para no exponer por accidente campos que
// se agreguen después, como costos internos.
const CATEGORY_COLUMNS = 'id, name, slug, parent_id, image_path';
const PRODUCT_COLUMNS =
  'id, category_id, slug, name, description, price, wholesale_price, wholesale_min_qty, ' +
  'price_tiers, status, image_path, colors, is_featured, ' +
  'personalization_type, personalization_label, personalization_max_length, variants';

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parent_id,
    imageUrl: publicImageUrl(row.image_path),
  };
}

function toProduct(row: ProductRow): Product {
  // Si el producto es anterior a los escalones, su mayoreo de siempre cuenta como primer escalón.
  const tierRows =
    row.price_tiers ??
    (row.wholesale_price !== null && row.wholesale_min_qty !== null
      ? [{ min_qty: row.wholesale_min_qty, price: Number(row.wholesale_price) }]
      : []);

  return {
    id: row.id,
    slug: row.slug,
    categoryId: row.category_id,
    name: row.name,
    description: row.description,
    price: Number(row.price),
    priceTiers: tierRows
      .map((tier) => ({ minQty: Number(tier.min_qty), price: Number(tier.price) }))
      .sort((a, b) => a.minQty - b.minQty),
    colors: row.colors ?? [],
    status: row.status,
    imageUrl: publicImageUrl(row.image_path),
    featured: row.is_featured,
    personalizationType: row.personalization_type,
    personalizationLabel: row.personalization_label,
    personalizationMaxLength: row.personalization_max_length,
    variants: (row.variants ?? []).map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: Number(variant.price),
    })),
  };
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly allCategories = signal<Category[]>([]);
  private readonly allProducts = signal<Product[]>([]);

  readonly status = signal<LoadStatus>('loading');

  readonly categories = this.allCategories.asReadonly();
  readonly products = this.allProducts.asReadonly();

  readonly topLevelCategories = computed(() =>
    this.allCategories().filter((category) => category.parentId === null),
  );

  readonly featuredProducts = computed(() =>
    this.allProducts().filter((product) => product.featured),
  );

  constructor() {
    void this.load();
  }

  /** Carga categorías y productos activos desde Supabase. */
  async load(): Promise<void> {
    this.status.set('loading');

    try {
      const [categoriesResult, productsResult] = await Promise.all([
        supabase
          .from('categories')
          .select(CATEGORY_COLUMNS)
          .eq('is_active', true)
          .order('sort_order'),
        supabase.from('products').select(PRODUCT_COLUMNS).eq('is_active', true).order('id'),
      ]);

      if (categoriesResult.error || productsResult.error) {
        console.error('Error al cargar el catálogo:', categoriesResult.error ?? productsResult.error);
        this.status.set('error');
        return;
      }

      const fetched = ((categoriesResult.data ?? []) as unknown as CategoryRow[]).map(toCategory);

      // Una subcategoría solo se muestra si su categoría principal también está activa.
      const fetchedIds = new Set(fetched.map((category) => category.id));
      const categories = fetched.filter(
        (category) => category.parentId === null || fetchedIds.has(category.parentId),
      );

      // Un producto solo se muestra si su categoría está activa.
      const visibleCategoryIds = new Set(categories.map((category) => category.id));
      const products = ((productsResult.data ?? []) as unknown as ProductRow[])
        .filter((row) => visibleCategoryIds.has(row.category_id))
        .map(toProduct);

      this.allCategories.set(categories);
      this.allProducts.set(products);
      this.status.set('ready');
    } catch (error) {
      console.error('Error al cargar el catálogo:', error);
      this.status.set('error');
    }
  }

  findCategoryBySlug(slug: string | undefined): Category | undefined {
    if (!slug) return undefined;
    return this.allCategories().find((category) => category.slug === slug);
  }

  findProductBySlug(slug: string | undefined): Product | undefined {
    if (!slug) return undefined;
    return this.allProducts().find((product) => product.slug === slug);
  }

  childrenOf(categoryId: number): Category[] {
    return this.allCategories().filter((category) => category.parentId === categoryId);
  }

  /** Ruta desde la categoría principal hasta la indicada. Ej.: Llaveros > Clickers */
  categoryPath(categoryId: number): Category[] {
    const categories = this.allCategories();
    const path: Category[] = [];
    let current = categories.find((category) => category.id === categoryId);

    while (current) {
      path.unshift(current);
      const parentId = current.parentId;
      current = parentId === null ? undefined : categories.find((category) => category.id === parentId);
    }
    return path;
  }

  /** La categoría indicada y todas sus subcategorías (a cualquier nivel). */
  categoryWithDescendantIds(categoryId: number): number[] {
    const ids = [categoryId];
    for (const child of this.childrenOf(categoryId)) {
      ids.push(...this.categoryWithDescendantIds(child.id));
    }
    return ids;
  }
}