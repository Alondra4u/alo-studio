export type ProductStatus = 'disponible' | 'bajo_pedido' | 'personalizable' | 'agotado';

export type PersonalizationType = 'none' | 'text' | 'per_character';

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  disponible: 'Disponible',
  bajo_pedido: 'Bajo pedido',
  personalizable: 'Personalizable',
  agotado: 'Agotado',
};

/** Una presentación de un producto (por ejemplo "Lote de 50 fichas"), con precio fijo. */
export interface ProductVariant {
  id: string;
  name: string;
  price: number;
}

export interface Product {
  id: number;
  slug: string;
  categoryId: number;
  name: string;
  description: string;
  price: number;
  wholesalePrice: number | null;
  wholesaleMinQty: number | null;
  colors: string[];
  status: ProductStatus;
  imageUrl: string | null;
  featured: boolean;
  personalizationType: PersonalizationType;
  personalizationLabel: string | null;
  personalizationMaxLength: number | null;
  /** Vacío si el producto no se vende por presentaciones. */
  variants: ProductVariant[];
}