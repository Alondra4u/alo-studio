import { PersonalizationType, ProductStatus } from '../models/product';
import { normalizeText } from './text';

export const MAX_VARIANTS = 12;

/** Una presentación dentro del formulario (el precio se guarda como texto). */
export interface VariantForm {
  id: string;
  name: string;
  price: string;
}

/** Una presentación tal como se guarda en la base de datos. */
export interface ProductVariantRow {
  id: string;
  name: string;
  price: number;
}

/** Valores del formulario. Los números se guardan como texto para poder dejarlos vacíos. */
export interface ProductForm {
  name: string;
  slug: string;
  categoryId: number | null;
  description: string;
  price: string;
  wholesalePrice: string;
  wholesaleMinQty: string;
  stock: string;
  status: ProductStatus;
  featured: boolean;
  isActive: boolean;
  colors: string[];
  personalizationType: PersonalizationType;
  personalizationLabel: string;
  personalizationMaxLength: string;
  variants: VariantForm[];
}

/** Columnas de la tabla products que edita el formulario. */
export interface ProductDetailRow {
  name: string;
  slug: string;
  category_id: number;
  description: string;
  price: number | string;
  wholesale_price: number | string | null;
  wholesale_min_qty: number | null;
  stock: number;
  status: ProductStatus;
  is_featured: boolean;
  is_active: boolean;
  colors: string[] | null;
  personalization_type: PersonalizationType;
  personalization_label: string | null;
  personalization_max_length: number | null;
  variants: ProductVariantRow[] | null;
}

export const PRODUCT_DETAIL_COLUMNS =
  'name, slug, category_id, description, price, wholesale_price, wholesale_min_qty, stock, ' +
  'status, is_featured, is_active, colors, personalization_type, personalization_label, ' +
  'personalization_max_length, variants';

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

export function newVariantId(): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return 'v' + random.replace(/-/g, '').slice(0, 8);
}

export function emptyVariant(): VariantForm {
  return { id: newVariantId(), name: '', price: '' };
}

export function emptyProductForm(): ProductForm {
  return {
    name: '',
    slug: '',
    categoryId: null,
    description: '',
    price: '',
    wholesalePrice: '',
    wholesaleMinQty: '',
    stock: '0',
    status: 'disponible',
    featured: false,
    isActive: true,
    colors: [],
    personalizationType: 'none',
    personalizationLabel: '',
    personalizationMaxLength: '',
    variants: [],
  };
}

/** "Lámpara luna" -> "lampara-luna" */
export function slugify(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

function parseNumber(value: string): number | null {
  const text = value.trim().replace(',', '.');
  if (text === '') return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function parseInteger(value: string): number | null {
  const number = parseNumber(value);
  return number !== null && Number.isInteger(number) ? number : null;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Devuelve un mensaje por cada campo con problema. Vacío = todo correcto. */
export function validateProductForm(form: ProductForm): Record<string, string> {
  const errors: Record<string, string> = {};
  const usesVariants = form.variants.length > 0;

  if (!form.name.trim()) {
    errors['name'] = 'Escribe el nombre del producto.';
  }

  if (!form.slug) {
    errors['slug'] = 'El enlace es obligatorio.';
  } else if (!SLUG_PATTERN.test(form.slug)) {
    errors['slug'] = 'Usa solo minúsculas, números y guiones (sin espacios ni acentos).';
  }

  if (form.categoryId === null) {
    errors['categoryId'] = 'Elige una categoría.';
  }

  if (usesVariants) {
    if (form.variants.length > MAX_VARIANTS) {
      errors['variants'] = `Puedes tener hasta ${MAX_VARIANTS} presentaciones.`;
    } else {
      const names = new Set<string>();

      for (const variant of form.variants) {
        const price = parseNumber(variant.price);

        if (!variant.name.trim() || price === null || price < 0) {
          errors['variants'] = 'Cada presentación necesita un nombre y un precio válido (0 o más).';
          break;
        }

        const key = normalizeText(variant.name);
        if (names.has(key)) {
          errors['variants'] = 'Los nombres de las presentaciones no se pueden repetir.';
          break;
        }
        names.add(key);
      }
    }
  } else {
    const price = parseNumber(form.price);
    if (price === null || price < 0) {
      errors['price'] = 'Escribe un precio válido (0 o más).';
    }

    const hasWholesalePrice = form.wholesalePrice.trim() !== '';
    const hasWholesaleQty = form.wholesaleMinQty.trim() !== '';
    if (hasWholesalePrice !== hasWholesaleQty) {
      errors['wholesale'] =
        'Para el mayoreo completa el precio y la cantidad mínima, o deja los dos vacíos.';
    } else if (hasWholesalePrice) {
      const wholesalePrice = parseNumber(form.wholesalePrice);
      const wholesaleQty = parseInteger(form.wholesaleMinQty);

      if (wholesalePrice === null || wholesalePrice < 0) {
        errors['wholesale'] = 'El precio de mayoreo no es válido.';
      } else if (price !== null && wholesalePrice >= price) {
        errors['wholesale'] = 'El precio de mayoreo debe ser menor que el precio normal.';
      } else if (wholesaleQty === null || wholesaleQty < 2) {
        errors['wholesale'] = 'La cantidad mínima de mayoreo debe ser un número entero de 2 o más.';
      }
    }

    if (form.personalizationType !== 'none') {
      if (!form.personalizationLabel.trim()) {
        errors['personalizationLabel'] = 'Escribe cómo se llama el campo (por ejemplo: Nombre).';
      }
      const maxLength = parseInteger(form.personalizationMaxLength);
      if (maxLength === null || maxLength < 1 || maxLength > 100) {
        errors['personalizationMaxLength'] = 'El máximo de caracteres debe estar entre 1 y 100.';
      }
    }
  }

  const stock = parseInteger(form.stock);
  if (stock === null || stock < 0) {
    errors['stock'] = 'Las existencias deben ser un número entero de 0 o más.';
  }

  if (form.colors.some((color) => !isHexColor(color))) {
    errors['colors'] = 'Alguno de los colores no es válido.';
  }

  return errors;
}

/** Datos listos para guardar en Supabase. Úsalo solo cuando el formulario ya es válido. */
export function toPayload(form: ProductForm) {
  const variants: ProductVariantRow[] = form.variants.map((variant) => ({
    id: variant.id,
    name: variant.name.trim(),
    price: roundMoney(parseNumber(variant.price) ?? 0),
  }));
  const usesVariants = variants.length > 0;

  // Con presentaciones, el precio base es el de la más barata (el "Desde" de la tienda).
  const price = usesVariants
    ? Math.min(...variants.map((variant) => variant.price))
    : roundMoney(parseNumber(form.price) ?? 0);

  const wholesalePrice = parseNumber(form.wholesalePrice);
  const hasWholesale =
    !usesVariants && form.wholesalePrice.trim() !== '' && form.wholesaleMinQty.trim() !== '';
  const customized = !usesVariants && form.personalizationType !== 'none';

  return {
    name: form.name.trim(),
    slug: form.slug,
    category_id: form.categoryId,
    description: form.description.trim(),
    price,
    wholesale_price: hasWholesale && wholesalePrice !== null ? roundMoney(wholesalePrice) : null,
    wholesale_min_qty: hasWholesale ? parseInteger(form.wholesaleMinQty) : null,
    stock: parseInteger(form.stock) ?? 0,
    status: form.status,
    is_featured: form.featured,
    is_active: form.isActive,
    colors: form.colors.map((color) => color.toUpperCase()),
    personalization_type: customized ? form.personalizationType : 'none',
    personalization_label: customized ? form.personalizationLabel.trim() : null,
    personalization_max_length: customized ? parseInteger(form.personalizationMaxLength) : null,
    variants: usesVariants ? variants : null,
  };
}

export function formFromRow(row: ProductDetailRow): ProductForm {
  return {
    name: row.name,
    slug: row.slug,
    categoryId: row.category_id,
    description: row.description,
    price: String(row.price),
    wholesalePrice: row.wholesale_price === null ? '' : String(row.wholesale_price),
    wholesaleMinQty: row.wholesale_min_qty === null ? '' : String(row.wholesale_min_qty),
    stock: String(row.stock),
    status: row.status,
    featured: row.is_featured,
    isActive: row.is_active,
    colors: row.colors ?? [],
    personalizationType: row.personalization_type,
    personalizationLabel: row.personalization_label ?? '',
    personalizationMaxLength:
      row.personalization_max_length === null ? '' : String(row.personalization_max_length),
    variants: (row.variants ?? []).map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: String(variant.price),
    })),
  };
}