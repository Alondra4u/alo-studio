import { PriceType } from '../models/cart';
import { Product } from '../models/product';

export interface AppliedPrice {
  unitPrice: number;
  priceType: PriceType;
}

/** Precio unitario que corresponde a una cantidad: mayoreo si alcanza el mínimo. */
export function getAppliedPrice(product: Product, quantity: number): AppliedPrice {
  const { wholesalePrice, wholesaleMinQty } = product;

  if (wholesalePrice !== null && wholesaleMinQty !== null && quantity >= wholesaleMinQty) {
    return { unitPrice: wholesalePrice, priceType: 'mayoreo' };
  }
  return { unitPrice: product.price, priceType: 'normal' };
}

/** Piezas que faltan para alcanzar el mayoreo (0 si ya lo alcanzó o no tiene mayoreo). */
export function piecesToWholesale(product: Product, quantity: number): number {
  const { wholesalePrice, wholesaleMinQty } = product;
  if (wholesalePrice === null || wholesaleMinQty === null) return 0;
  return Math.max(0, wholesaleMinQty - quantity);
}