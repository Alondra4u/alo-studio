import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminBulkService, describeBulkResult } from '../../../core/admin-bulk.service';
import { AdminCatalogService } from '../../../core/admin-catalog.service';
import { categoryPath, childrenOf, descendantIds, flattenCategories } from '../../../core/category-tree';
import { normalizeText } from '../../../core/text';
import { AdminProduct } from '../../../models/admin';
import { PRODUCT_STATUS_LABELS, ProductStatus } from '../../../models/product';
import { SmartImage } from '../../../shared/smart-image/smart-image';

type QuickFilter = 'all' | 'hidden' | 'soldout' | 'custom';

@Component({
  selector: 'app-admin-products',
  imports: [CurrencyPipe, NgTemplateOutlet, RouterLink, SmartImage],
  templateUrl: './admin-products.html',
  styleUrl: './admin-products.css',
})
export class AdminProducts {
  private readonly catalog = inject(AdminCatalogService);
  private readonly bulk = inject(AdminBulkService);

  protected readonly state = this.catalog.state;

  // Filtros
  protected readonly search = signal('');
  protected readonly selectedId = signal<number | null>(null);
  protected readonly quick = signal<QuickFilter>('all');
  protected readonly grouped = signal(true);

  // Cambios de visibilidad en curso
  protected readonly savingIds = signal<ReadonlySet<number>>(new Set());
  protected readonly actionError = signal('');

  // Selección para eliminar en lote
  protected readonly selectMode = signal(false);
  protected readonly selectedIds = signal<ReadonlySet<number>>(new Set());
  protected readonly bulkBusy = signal(false);
  protected readonly bulkNotice = signal<{ text: string; warning: boolean } | null>(null);

  private readonly categories = this.catalog.categories;

  protected readonly topCategories = computed(() => childrenOf(this.categories(), null));

  protected readonly selectedCategory = computed(() =>
    this.categories().find((category) => category.id === this.selectedId()),
  );

  protected readonly activeTop = computed(() => {
    const selected = this.selectedCategory();
    return selected ? categoryPath(this.categories(), selected.id)[0] : undefined;
  });

  protected readonly subcategories = computed(() => {
    const top = this.activeTop();
    return top ? childrenOf(this.categories(), top.id) : [];
  });

  private readonly flat = computed(() => flattenCategories(this.categories()));
  private readonly labels = computed(
    () => new Map(this.flat().map((item) => [item.category.id, item.label])),
  );
  private readonly order = computed(
    () => new Map(this.flat().map((item, index) => [item.category.id, index])),
  );

  /** Productos por categoría, contando también los de sus subcategorías. */
  protected readonly counts = computed(() => {
    const categories = this.categories();
    const products = this.catalog.products();
    const result = new Map<number, number>();

    for (const category of categories) {
      const ids = new Set(descendantIds(categories, category.id));
      result.set(category.id, products.filter((product) => ids.has(product.categoryId)).length);
    }
    return result;
  });

  protected readonly quickCounts = computed(() => {
    const products = this.catalog.products();
    return {
      all: products.length,
      hidden: products.filter((product) => !product.isActive).length,
      soldout: products.filter((product) => product.status === 'agotado').length,
      custom: products.filter((product) => this.isCustomizable(product)).length,
    };
  });

  protected readonly filtered = computed(() => {
    const selected = this.selectedCategory();
    const allowed = selected ? new Set(descendantIds(this.categories(), selected.id)) : null;
    const term = normalizeText(this.search());
    const quick = this.quick();

    return this.catalog
      .products()
      .filter((product) => {
        if (allowed && !allowed.has(product.categoryId)) return false;
        if (term && !normalizeText(`${product.name} ${product.slug}`).includes(term)) return false;

        switch (quick) {
          case 'hidden':
            return !product.isActive;
          case 'soldout':
            return product.status === 'agotado';
          case 'custom':
            return this.isCustomizable(product);
          default:
            return true;
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });

  /** Los productos filtrados, cortados por categoría y en orden de árbol. */
  protected readonly groups = computed(() => {
    const labels = this.labels();
    const order = this.order();
    const byCategory = new Map<number, AdminProduct[]>();

    for (const product of this.filtered()) {
      const list = byCategory.get(product.categoryId) ?? [];
      list.push(product);
      byCategory.set(product.categoryId, list);
    }

    return [...byCategory.entries()]
      .sort((a, b) => (order.get(a[0]) ?? 999) - (order.get(b[0]) ?? 999))
      .map(([categoryId, products]) => ({
        categoryId,
        label: labels.get(categoryId) ?? 'Sin categoría',
        products,
      }));
  });

  protected readonly hasFilters = computed(
    () => this.selectedId() !== null || this.quick() !== 'all' || this.search().trim() !== '',
  );

  /** Marcados que además están a la vista: solo con estos actúan los botones. */
  protected readonly selectedShown = computed(() =>
    this.filtered().filter((product) => this.selectedIds().has(product.id)),
  );
  protected readonly selectedCount = computed(() => this.selectedShown().length);
  protected readonly allShownSelected = computed(
    () => this.filtered().length > 0 && this.selectedCount() === this.filtered().length,
  );

  constructor() {
    void this.catalog.load();
  }

  protected reload(): void {
    void this.catalog.load();
  }

  protected statusLabel(status: ProductStatus): string {
    return PRODUCT_STATUS_LABELS[status];
  }

  protected categoryLabel(categoryId: number): string {
    return this.labels().get(categoryId) ?? '—';
  }

  protected isSaving(productId: number): boolean {
    return this.savingIds().has(productId);
  }

  protected selectCategory(categoryId: number | null): void {
    this.selectedId.set(categoryId);
  }

  protected setQuick(filter: QuickFilter): void {
    this.quick.set(filter);
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected toggleGrouped(): void {
    this.grouped.set(!this.grouped());
  }

  protected clearFilters(): void {
    this.search.set('');
    this.selectedId.set(null);
    this.quick.set('all');
  }

  protected async toggleVisibility(product: AdminProduct): Promise<void> {
    if (this.isSaving(product.id)) return;

    this.actionError.set('');
    this.savingIds.update((ids) => new Set(ids).add(product.id));

    const saved = await this.catalog.setProductActive(product.id, !product.isActive);

    this.savingIds.update((ids) => {
      const next = new Set(ids);
      next.delete(product.id);
      return next;
    });

    if (!saved) {
      this.actionError.set(
        `No se pudo cambiar la visibilidad de "${product.name}". Revisa tu sesión e inténtalo de nuevo.`,
      );
    }
  }

  // --- Selección y eliminación en lote ---

  protected startSelecting(): void {
    this.bulkNotice.set(null);
    this.selectMode.set(true);
  }

  protected stopSelecting(): void {
    this.selectedIds.set(new Set());
    this.selectMode.set(false);
  }

  protected isSelected(productId: number): boolean {
    return this.selectedIds().has(productId);
  }

  protected toggleSelected(productId: number): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  }

  protected toggleAllShown(): void {
    const shown = this.filtered();
    const selecting = !this.allShownSelected();

    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      for (const product of shown) {
        if (selecting) {
          next.add(product.id);
        } else {
          next.delete(product.id);
        }
      }
      return next;
    });
  }

  protected async deleteSelected(): Promise<void> {
    const items = this.selectedShown();
    if (items.length === 0 || this.bulkBusy()) return;

    const preview = items
      .slice(0, 5)
      .map((product) => `• ${product.name}`)
      .join('\n');
    const more = items.length > 5 ? `\n… y ${items.length - 5} más` : '';

    const confirmed = confirm(
      `¿Eliminar ${items.length} ${items.length === 1 ? 'producto' : 'productos'}?\n\n${preview}${more}\n\n` +
        'También se borran sus fotos y no se puede deshacer.\n' +
        'Si solo quieres quitarlos de la tienda, mejor ocúltalos.',
    );
    if (!confirmed) return;

    this.bulkBusy.set(true);
    this.bulkNotice.set(null);
    this.actionError.set('');

    const result = await this.bulk.deleteProducts(items.map((product) => product.id));

    this.bulkBusy.set(false);
    this.stopSelecting();
    this.bulkNotice.set({
      text: describeBulkResult(result, 'producto'),
      warning: result.skipped.length > 0 || !!result.error,
    });
  }

  private isCustomizable(product: AdminProduct): boolean {
    return product.personalizationType !== 'none' || product.status === 'personalizable';
  }
}