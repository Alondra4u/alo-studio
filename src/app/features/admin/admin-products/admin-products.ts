import { Component, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { supabase } from '../../../core/supabase.client';
import { PRODUCT_STATUS_LABELS, ProductStatus } from '../../../models/product';

interface AdminProductRow {
  id: number;
  name: string;
  slug: string;
  price: number | string;
  status: ProductStatus;
  is_active: boolean;
  category_id: number;
}

interface AdminCategoryRow {
  id: number;
  name: string;
}

@Component({
  selector: 'app-admin-products',
  imports: [CurrencyPipe],
  templateUrl: './admin-products.html',
  styleUrl: './admin-products.css',
})
export class AdminProducts {
  protected readonly statusLabels = PRODUCT_STATUS_LABELS;
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly products = signal<AdminProductRow[]>([]);

  private readonly categoryNames = signal<Map<number, string>>(new Map());

  constructor() {
    void this.load();
  }

  protected categoryName(categoryId: number): string {
    return this.categoryNames().get(categoryId) ?? '—';
  }

  protected async load(): Promise<void> {
    this.state.set('loading');

    try {
      const [productsResult, categoriesResult] = await Promise.all([
        supabase
          .from('products')
          .select('id, name, slug, price, status, is_active, category_id')
          .order('id'),
        supabase.from('categories').select('id, name'),
      ]);

      if (productsResult.error || categoriesResult.error) {
        console.error('Error al cargar productos:', productsResult.error ?? categoriesResult.error);
        this.state.set('error');
        return;
      }

      const categories = (categoriesResult.data ?? []) as unknown as AdminCategoryRow[];
      this.categoryNames.set(new Map(categories.map((category) => [category.id, category.name])));
      this.products.set((productsResult.data ?? []) as unknown as AdminProductRow[]);
      this.state.set('ready');
    } catch (error) {
      console.error('Error al cargar productos:', error);
      this.state.set('error');
    }
  }
}