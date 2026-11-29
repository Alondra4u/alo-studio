import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminCatalogService } from '../../../core/admin-catalog.service';
import { AdminCategoryService } from '../../../core/admin-category.service';
import { childrenOf } from '../../../core/category-tree';
import {
  CategoryForm,
  emptyCategoryForm,
  validateCategoryForm,
} from '../../../core/category-form';
import { ImageError, blobToDataUrl, prepareProductImage } from '../../../core/image-resize';
import { slugify } from '../../../core/product-form';
import { publicImageUrl } from '../../../core/supabase.client';
import { SmartImage } from '../../../shared/smart-image/smart-image';

/** Las fotos de categoría se muestran en formato horizontal 4:3 en la página de inicio. */
const CATEGORY_IMAGE_ASPECT = 4 / 3;

@Component({
  selector: 'app-admin-category-form',
  imports: [RouterLink, SmartImage],
  templateUrl: './admin-category-form.html',
  styleUrl: './admin-category-form.css',
})
export class AdminCategoryForm implements OnInit {
  private readonly catalog = inject(AdminCatalogService);
  private readonly api = inject(AdminCategoryService);
  private readonly router = inject(Router);

  // Vienen de la URL: /admin/categorias/:id  y  /admin/categorias/nueva?padre=7
  readonly id = input<string>();
  readonly padre = input<string>();

  protected readonly loadState = signal<'loading' | 'ready' | 'notfound' | 'error'>('loading');
  protected readonly editingId = signal<number | null>(null);
  protected readonly form = signal<CategoryForm>(emptyCategoryForm());
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly deleting = signal(false);
  protected readonly saveError = signal('');

  // Foto
  protected readonly currentImagePath = signal<string | null>(null);
  protected readonly newImage = signal<Blob | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly imageRemoved = signal(false);
  protected readonly imageError = signal('');
  protected readonly processing = signal(false);

  private readonly slugTouched = signal(false);

  protected readonly errors = computed(() => validateCategoryForm(this.form()));
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  /** Categorías principales que se pueden elegir como "categoría principal". */
  protected readonly parentOptions = computed(() =>
    childrenOf(this.catalog.categories(), null).filter(
      (category) => category.id !== this.editingId(),
    ),
  );

  protected readonly hasChildren = computed(() => {
    const id = this.editingId();
    return id !== null && this.catalog.categories().some((category) => category.parentId === id);
  });

  protected readonly shownImage = computed(() => {
    const preview = this.previewUrl();
    if (preview) return preview;
    return this.imageRemoved() ? null : publicImageUrl(this.currentImagePath());
  });

  /** Por qué no se puede eliminar (vacío si se puede). */
  protected readonly deleteBlocker = computed(() => {
    const id = this.editingId();
    if (id === null) return '';

    const children = this.catalog.categories().filter((category) => category.parentId === id).length;
    if (children > 0) {
      return `Tiene ${children} ${children === 1 ? 'subcategoría' : 'subcategorías'}. Elimínalas o muévelas antes.`;
    }

    const products = this.catalog.products().filter((product) => product.categoryId === id).length;
    if (products > 0) {
      return `Tiene ${products} ${products === 1 ? 'producto' : 'productos'}. Muévelos a otra categoría o elimínalos antes.`;
    }
    return '';
  });

  async ngOnInit(): Promise<void> {
    const raw = this.id();
    let categoryId: number | null = null;

    if (raw !== undefined) {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 1) {
        this.loadState.set('notfound');
        return;
      }
      categoryId = parsed;
    }

    await this.catalog.load();
    if (this.catalog.state() === 'error') {
      this.loadState.set('error');
      return;
    }

    if (categoryId !== null) {
      const result = await this.api.get(categoryId);
      if (result.status !== 'ok') {
        this.loadState.set(result.status);
        return;
      }
      this.form.set(result.form);
      this.currentImagePath.set(result.imagePath);
      this.editingId.set(categoryId);
      this.slugTouched.set(true);
    } else {
      // "+ Subcategoría" abre este formulario con la categoría principal ya elegida.
      const parentId = Number(this.padre());
      const parent = this.catalog.categories().find((category) => category.id === parentId);
      if (parent && parent.parentId === null) {
        this.form.set(emptyCategoryForm(parent.id));
      }
    }

    this.loadState.set('ready');
  }

  // --- Cambios en los campos ---

  protected onName(event: Event): void {
    const name = (event.target as HTMLInputElement).value;
    this.form.update((form) => ({
      ...form,
      name,
      // En una categoría nueva el enlace sigue al nombre, mientras no lo cambies a mano.
      slug: this.slugTouched() ? form.slug : slugify(name),
    }));
  }

  protected onSlug(event: Event): void {
    const value = (event.target as HTMLInputElement).value
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
    this.slugTouched.set(true);
    this.form.update((form) => ({ ...form, slug: value }));
  }

  protected onParent(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    this.form.update((form) => ({
      ...form,
      parentId: Number.isInteger(value) && value > 0 ? value : null,
    }));
  }

  protected onActive(event: Event): void {
    const isActive = (event.target as HTMLInputElement).checked;
    this.form.update((form) => ({ ...form, isActive }));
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
      const blob = await prepareProductImage(file, CATEGORY_IMAGE_ASPECT);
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
    await this.router.navigate(['/admin/categorias']);
  }

  protected async deleteCategory(): Promise<void> {
    const id = this.editingId();
    if (id === null || this.deleting() || this.saving() || this.deleteBlocker()) return;

    const name = this.form().name || 'esta categoría';
    const confirmed = confirm(
      `¿Eliminar "${name}"? Esta acción no se puede deshacer.\n\n` +
        'Si solo quieres quitarla de la tienda por un tiempo, mejor desmarca "Visible en la tienda".',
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
    await this.router.navigate(['/admin/categorias']);
  }
}