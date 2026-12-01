import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminBulkService, describeBulkResult } from '../../../core/admin-bulk.service';
import { AdminCatalogService } from '../../../core/admin-catalog.service';
import { AdminCategoryService } from '../../../core/admin-category.service';
import { childrenOf } from '../../../core/category-tree';
import { AdminCategory } from '../../../models/admin';
import { SmartImage } from '../../../shared/smart-image/smart-image';

@Component({
  selector: 'app-admin-categories',
  imports: [NgTemplateOutlet, RouterLink, SmartImage],
  templateUrl: './admin-categories.html',
  styleUrl: './admin-categories.css',
})
export class AdminCategories {
  private readonly catalog = inject(AdminCatalogService);
  private readonly api = inject(AdminCategoryService);
  private readonly bulk = inject(AdminBulkService);

  protected readonly state = this.catalog.state;
  protected readonly savingIds = signal<ReadonlySet<number>>(new Set());
  protected readonly actionError = signal('');

  // Selección para eliminar en lote
  protected readonly selectMode = signal(false);
  protected readonly selectedIds = signal<ReadonlySet<number>>(new Set());
  protected readonly bulkBusy = signal(false);
  protected readonly bulkNotice = signal<{ text: string; warning: boolean } | null>(null);

  /** Árbol de categorías con su número de productos. */
  protected readonly tree = computed(() => {
    const categories = this.catalog.categories();
    const products = this.catalog.products();

    const direct = new Map<number, number>();
    for (const product of products) {
      direct.set(product.categoryId, (direct.get(product.categoryId) ?? 0) + 1);
    }

    return childrenOf(categories, null).map((top) => {
      const subs = childrenOf(categories, top.id).map((sub) => ({
        category: sub,
        count: direct.get(sub.id) ?? 0,
      }));
      const count = (direct.get(top.id) ?? 0) + subs.reduce((sum, item) => sum + item.count, 0);
      return { category: top, count, subs };
    });
  });

  /** Marcadas que todavía existen. */
  protected readonly selectedList = computed(() => {
    const selected = this.selectedIds();
    return this.catalog.categories().filter((category) => selected.has(category.id));
  });
  protected readonly selectedCount = computed(() => this.selectedList().length);

  constructor() {
    void this.catalog.load();
  }

  protected reload(): void {
    void this.catalog.load();
  }

  protected isSaving(id: number): boolean {
    return this.savingIds().has(id);
  }

  protected async toggle(category: AdminCategory): Promise<void> {
    if (this.isSaving(category.id)) return;

    this.actionError.set('');
    this.savingIds.update((ids) => new Set(ids).add(category.id));

    const saved = await this.api.setActive(category.id, !category.isActive);

    this.savingIds.update((ids) => {
      const next = new Set(ids);
      next.delete(category.id);
      return next;
    });

    if (!saved) {
      this.actionError.set(
        `No se pudo cambiar la visibilidad de "${category.name}". Revisa tu sesión e inténtalo de nuevo.`,
      );
    }
  }

  /** Sube (-1) o baja (+1) una categoría dentro de su nivel. */
  protected async move(category: AdminCategory, direction: -1 | 1): Promise<void> {
    const siblings = childrenOf(this.catalog.categories(), category.parentId);
    const index = siblings.findIndex((item) => item.id === category.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= siblings.length) return;

    const ordered = siblings.map((item) => item.id);
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];

    this.actionError.set('');
    const saved = await this.api.reorder(ordered);
    if (!saved) {
      this.actionError.set('No se pudo cambiar el orden. Inténtalo de nuevo.');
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

  protected isSelected(id: number): boolean {
    return this.selectedIds().has(id);
  }

  /** Marcar una principal marca también sus subcategorías. */
  protected toggleSelected(category: AdminCategory): void {
    const subIds =
      category.parentId === null
        ? childrenOf(this.catalog.categories(), category.id).map((sub) => sub.id)
        : [];
    const selecting = !this.selectedIds().has(category.id);

    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      for (const id of [category.id, ...subIds]) {
        if (selecting) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  }

  protected async deleteSelected(): Promise<void> {
    const items = this.selectedList();
    if (items.length === 0 || this.bulkBusy()) return;

    const preview = items
      .slice(0, 6)
      .map((category) => `• ${category.name}`)
      .join('\n');
    const more = items.length > 6 ? `\n… y ${items.length - 6} más` : '';

    const confirmed = confirm(
      `¿Eliminar ${items.length} ${items.length === 1 ? 'categoría' : 'categorías'}?\n\n${preview}${more}\n\n` +
        'Solo se eliminan las que no tengan productos ni subcategorías; las demás se saltan.\n' +
        'También se borran sus fotos y no se puede deshacer.\n' +
        'Si solo quieres quitarlas de la tienda, mejor ocúltalas.',
    );
    if (!confirmed) return;

    this.bulkBusy.set(true);
    this.bulkNotice.set(null);
    this.actionError.set('');

    const result = await this.bulk.deleteCategories(items.map((category) => category.id));

    this.bulkBusy.set(false);
    this.stopSelecting();
    this.bulkNotice.set({
      text: describeBulkResult(result, 'categoría'),
      warning: result.skipped.length > 0 || !!result.error,
    });
  }
}