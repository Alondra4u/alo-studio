import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminCatalogService } from '../../../core/admin-catalog.service';
import { AdminProductService } from '../../../core/admin-product.service';
import { flattenCategories } from '../../../core/category-tree';
import { ImageError, blobToDataUrl, prepareProductImage } from '../../../core/image-resize';
import {
  ProductForm,
  TierForm,
  VariantForm,
  emptyProductForm,
  emptyVariant,
  isHexColor,
  slugify,
  validateProductForm,
} from '../../../core/product-form';
import { publicImageUrl } from '../../../core/supabase.client';
import {
  PRODUCT_STATUS_LABELS,
  PersonalizationType,
  ProductStatus,
} from '../../../models/product';
import { SmartImage } from '../../../shared/smart-image/smart-image';
import { VariantsEditor } from './variants-editor/variants-editor';
import { TiersEditor } from './tiers-editor/tiers-editor';

type TextField =
  | 'description'
  | 'price'
  | 'stock'
  | 'personalizationLabel'
  | 'personalizationMaxLength';

@Component({
  selector: 'app-admin-product-form',
    imports: [RouterLink, SmartImage, VariantsEditor, TiersEditor],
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
  protected readonly deleting = signal(false);
  protected readonly saveError = signal('');
  protected readonly newColor = signal('#D982A8');

  // Foto
  protected readonly currentImagePath = signal<string | null>(null);
  protected readonly newImage = signal<Blob | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly imageRemoved = signal(false);
  protected readonly imageError = signal('');
  protected readonly processing = signal(false);

  private readonly slugTouched = signal(false);

  protected readonly errors = computed(() => validateProductForm(this.form()));
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);
  protected readonly categoryOptions = computed(() => flattenCategories(this.catalog.categories()));

  /** True cuando el producto se vende por presentaciones (cada una con su precio). */
  protected readonly usesVariants = computed(() => this.form().variants.length > 0);

  /** La foto que se está viendo: la nueva (vista previa), la actual, o ninguna. */
  protected readonly shownImage = computed(() => {
    const preview = this.previewUrl();
    if (preview) return preview;
    return this.imageRemoved() ? null : publicImageUrl(this.currentImagePath());
  });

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
      this.currentImagePath.set(result.imagePath);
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

  // --- Presentaciones ---

  protected onVariantsToggle(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;

    this.form.update((form) =>
      enabled
        ? {
            ...form,
            variants: [emptyVariant()],
            personalizationType: 'none',
            personalizationLabel: '',
            personalizationMaxLength: '',
          }
        : { ...form, variants: [] },
    );
  }

  protected onVariantsChange(variants: VariantForm[]): void {
    this.patch('variants', variants);
  }
    protected onTiersChange(tiers: TierForm[]): void {
    this.patch('tiers', tiers);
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

  // --- Foto ---

  protected async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;

    this.imageError.set('');
    this.processing.set(true);

    try {
      const blob = await prepareProductImage(file);
      this.previewUrl.set(await blobToDataUrl(blob));
      this.newImage.set(blob);
      this.imageRemoved.set(false);
    } catch (error) {
      this.imageError.set(
        error instanceof ImageError ? error.message : 'No se pudo preparar la imagen.',
      );
    } finally {
      this.processing.set(false);
    }
  }

  protected removeImage(): void {
    this.newImage.set(null);
    this.previewUrl.set(null);
    this.imageError.set('');
    if (this.currentImagePath()) {
      this.imageRemoved.set(true);
    }
  }

  protected restoreImage(): void {
    this.imageRemoved.set(false);
  }

  // --- Guardar y eliminar ---

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.processing() || this.deleting()) return;

    this.submitted.set(true);
    this.saveError.set('');
    if (this.hasErrors()) return;

    this.saving.set(true);
    const id = this.editingId();
    const result =
      id === null
        ? await this.api.create(this.form(), this.newImage())
        : await this.api.update(id, this.form(), {
            newImage: this.newImage(),
            removeImage: this.imageRemoved(),
            previousImagePath: this.currentImagePath(),
          });
    this.saving.set(false);

    if (!result.ok) {
      this.saveError.set(result.message ?? 'No se pudo guardar.');
      return;
    }
    await this.router.navigate(['/admin/productos']);
  }

  protected async deleteProduct(): Promise<void> {
    const id = this.editingId();
    if (id === null || this.deleting() || this.saving()) return;

    const name = this.form().name || 'este producto';
    const confirmed = confirm(
      `¿Eliminar "${name}"? Esta acción no se puede deshacer.\n\n` +
        'Si solo quieres quitarlo de la tienda, mejor desmarca "Visible en la tienda".',
    );
    if (!confirmed) return;

    this.deleting.set(true);
    this.saveError.set('');
    const result = await this.api.remove(id, this.currentImagePath());
    this.deleting.set(false);

    if (!result.ok) {
      this.saveError.set(result.message ?? 'No se pudo eliminar.');
      return;
    }
    await this.router.navigate(['/admin/productos']);
  }
}