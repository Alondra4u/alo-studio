import { Product, ProductVariant } from './product';

export type PriceType = 'normal' | 'mayoreo';

/** Lo que se guarda en el navegador. */
export interface CartItem {
  productId: number;
  quantity: number;
  customText: string | null;
  variantId: string | null;
}

/** Una fila del carrito, ya con el precio calculado. */
export interface CartLine {
  key: string;
  product: Product;
  /** La presentación elegida, si el producto se vende por presentaciones. */
  variant: ProductVariant | null;
  quantity: number;
  customText: string | null;
  /** Piezas por unidad: las teclas del nombre en productos por letra, 1 en los demás. */
  piecesPerUnit: number;
  /** Piezas totales de la fila: cantidad × piezas por unidad. */
  pieces: number;
  unitPrice: number;
  priceType: PriceType;
  subtotal: number;
  savings: number;
  piecesToWholesale: number;
}