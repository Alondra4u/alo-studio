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

/** Un precio por cantidad: a partir de `minQty` piezas, cada una cuesta `price`. */
export interface PriceTier {
  minQty: number;
  price: number;
}

export interface Product {
  id: number;
  slug: string;
  categoryId: number;
  name: string;
  description: string;
  /** Precio normal (por pieza, o el más bajo si el producto se vende por presentaciones). */
  price: number;
  /** Mayoreo escalonado, de menor a mayor cantidad. Vacío si el producto no tiene mayoreo. */
  priceTiers: PriceTier[];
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