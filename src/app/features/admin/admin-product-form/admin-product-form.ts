import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminCatalogService } from '../../../core/admin-catalog.service';
import { AdminProductService } from '../../../core/admin-product.service';
import { flattenCategories } from '../../../core/category-tree';
import {
  ProductForm,
  emptyProductForm,
  isHexColor,
  slugify,
  validateProductForm,
} from '../../../core/product-form';
import {
  PRODUCT_STATUS_LABELS,
  PersonalizationType,
  ProductStatus,
} from '../../../models/product';

type TextField =
  | 'description'
  | 'price'
  | 'wholesalePrice'
  | 'wholesaleMinQty'
  | 'stock'
  | 'personalizationLabel'
  | 'personalizationMaxLength';

@Component({
  selector: 'app-admin-product-form',
  imports: [RouterLink],
  templateUrl: './admin-product-form.html',
  styleUrl: './admin-product-form.css',
})
export class AdminProductForm implements OnInit {
  private readonly catalog = inject(AdminCatalogService);
  private readonly api = inject(AdminProductService);
  private readonly router = inject(Router);

  // Viene de la URL: /admin/productos/:id (no existe en /admin/productos/nuevo)
  readonly id = input<string>();

  protected readonly loadState = signal<'loading' | 'ready' | 'notfound' | 'error'>('loading');
  protected readonly editingId = signal<number | null>(null);
  protected readonly form = signal<ProductForm>(emptyProductForm());
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly newColor = signal('#D982A8');

  private readonly slugTouched = signal(false);

  protected readonly errors = computed(() => validateProductForm(this.form()));
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);
  protected readonly categoryOptions = computed(() => flattenCategories(this.catalog.categories()));

  protected readonly statusOptions = Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[];
  protected readonly statusLabels = PRODUCT_STATUS_LABELS;
  protected readonly palette = ['#D982A8', '#AD587F', '#B9A7F5', '#9ED9BC', '#FFF0F6', '#FFFFFF'];

  async ngOnInit(): Promise<void> {
    const raw = this.id();
    let productId: number | null = null;

    if (raw !== undefined) {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 1) {
        this.loadState.set('notfound');
        return;
      }
      productId = parsed;
    }

    // Las categorías se necesitan para el selector.
    await this.catalog.load();
    if (this.catalog.state() === 'error') {
      this.loadState.set('error');
      return;
    }

    if (productId !== null) {
      const result = await this.api.get(productId);
      if (result.status !== 'ok') {
        this.loadState.set(result.status);
        return;
      }
      this.form.set(result.form);
      this.editingId.set(productId);
      this.slugTouched.set(true);
    }

    this.loadState.set('ready');
  }

  // --- Cambios en los campos ---

  protected patch<K extends keyof ProductForm>(key: K, value: ProductForm[K]): void {
    this.form.update((form) => ({ ...form, [key]: value }));
  }

  protected onName(event: Event): void {
    const name = (event.target as HTMLInputElement).value;
    this.form.update((form) => ({
      ...form,
      name,
      // En un producto nuevo el enlace sigue al nombre, mientras no lo cambies a mano.
      slug: this.slugTouched() ? form.slug : slugify(name),
    }));
  }

  protected onSlug(event: Event): void {
    const value = (event.target as HTMLInputElement).value
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
    this.slugTouched.set(true);
    this.patch('slug', value);
  }

  protected onText(key: TextField, event: Event): void {
    const element = event.target as HTMLInputElement | HTMLTextAreaElement;
    this.patch(key, element.value);
  }

  protected onCategory(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    this.patch('categoryId', Number.isInteger(value) && value > 0 ? value : null);
  }

  protected onStatus(event: Event): void {
    this.patch('status', (event.target as HTMLSelectElement).value as ProductStatus);
  }

  protected onCheck(key: 'featured' | 'isActive', event: Event): void {
    this.patch(key, (event.target as HTMLInputElement).checked);
  }

  protected onPersonalization(event: Event): void {
    const type = (event.target as HTMLSelectElement).value as PersonalizationType;

    this.form.update((form) => {
      if (type === 'none') {
        return {
          ...form,
          personalizationType: type,
          personalizationLabel: '',
          personalizationMaxLength: '',
        };
      }
      return {
        ...form,
        personalizationType: type,
        personalizationLabel: form.personalizationLabel || 'Nombre',
        personalizationMaxLength: form.personalizationMaxLength || '12',
      };
    });
  }

  // --- Colores ---

  protected onNewColor(event: Event): void {
    this.newColor.set((event.target as HTMLInputElement).value);
  }

  protected addColor(color: string): void {
    const hex = color.toUpperCase();
    if (!isHexColor(hex) || this.form().colors.includes(hex)) return;
    this.patch('colors', [...this.form().colors, hex]);
  }

  protected removeColor(color: string): void {
    this.patch(
      'colors',
      this.form().colors.filter((item) => item !== color),
    );
  }

  // --- Guardar ---

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;

    this.submitted.set(true);
    this.saveError.set('');
    if (this.hasErrors()) return;

    this.saving.set(true);
    const id = this.editingId();
    const result = id === null ? await this.api.create(this.form()) : await this.api.update(id, this.form());
    this.saving.set(false);

    if (!result.ok) {
      this.saveError.set(result.message ?? 'No se pudo guardar.');
      return;
    }
    await this.router.navigate(['/admin/productos']);
  }
}