import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CatalogService } from '../../core/catalog.service';
import { ProductCard } from '../../shared/product-card/product-card';

/** Minúsculas y sin acentos, para que "lampara" encuentre "Lámpara". */
function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

@Component({
  selector: 'app-catalog',
  imports: [RouterLink, ProductCard],
  templateUrl: './catalog.html',
  styleUrl: './catalog.css',
})
export class Catalog {
  private readonly catalog = inject(CatalogService);
  private readonly router = inject(Router);

  // Vienen de la URL: /catalogo?categoria=llaveros&q=estrella
  readonly categoria = input<string>();
  readonly q = input<string>();

  protected readonly topLevelCategories = this.catalog.topLevelCategories;
  protected readonly searchText = computed(() => this.q() ?? '');

  protected readonly selectedCategory = computed(() =>
    this.catalog.findCategoryBySlug(this.categoria()),
  );

  protected readonly activeTopCategory = computed(() => {
    const selected = this.selectedCategory();
    return selected ? this.catalog.categoryPath(selected.id)[0] : undefined;
  });

  protected readonly subcategories = computed(() => {
    const top = this.activeTopCategory();
    return top ? this.catalog.childrenOf(top.id) : [];
  });

  protected readonly results = computed(() => {
    const selected = this.selectedCategory();
    const allowedIds = selected
      ? new Set(this.catalog.categoryWithDescendantIds(selected.id))
      : null;
    const term = normalizeText(this.searchText());

    return this.catalog.products().filter((product) => {
      const inCategory = !allowedIds || allowedIds.has(product.categoryId);
      const matchesSearch =
        !term || normalizeText(`${product.name} ${product.description}`).includes(term);
      return inCategory && matchesSearch;
    });
  });

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.router.navigate([], {
      queryParams: { q: value || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}