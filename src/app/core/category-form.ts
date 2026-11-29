import { SLUG_PATTERN } from './product-form';

export interface CategoryForm {
  name: string;
  slug: string;
  parentId: number | null;
  isActive: boolean;
}

/** Columnas de la tabla categories que edita el formulario. */
export interface CategoryDetailRow {
  name: string;
  slug: string;
  parent_id: number | null;
  is_active: boolean;
  image_path: string | null;
}

export const CATEGORY_DETAIL_COLUMNS = 'name, slug, parent_id, is_active, image_path';

export function emptyCategoryForm(parentId: number | null = null): CategoryForm {
  return { name: '', slug: '', parentId, isActive: true };
}

export function categoryFormFromRow(row: CategoryDetailRow): CategoryForm {
  return {
    name: row.name,
    slug: row.slug,
    parentId: row.parent_id,
    isActive: row.is_active,
  };
}

/** Devuelve un mensaje por cada campo con problema. Vacío = todo correcto. */
export function validateCategoryForm(form: CategoryForm): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!form.name.trim()) {
    errors['name'] = 'Escribe el nombre de la categoría.';
  }

  if (!form.slug) {
    errors['slug'] = 'El enlace es obligatorio.';
  } else if (!SLUG_PATTERN.test(form.slug)) {
    errors['slug'] = 'Usa solo minúsculas, números y guiones (sin espacios ni acentos).';
  }

  return errors;
}