import { PriceType } from '../models/cart';
import { PriceTier, Product } from '../models/product';

export interface AppliedPrice {
  unitPrice: number;
  priceType: PriceType;
  tier: PriceTier | null;
}

function sortedTiers(product: Product): PriceTier[] {
  return [...product.priceTiers].sort((a, b) => a.minQty - b.minQty);
}

/** El escalón que corresponde a una cantidad: el de mayor cantidad mínima que ya se alcanzó. */
export function activeTier(product: Product, quantity: number): PriceTier | null {
  let found: PriceTier | null = null;
  for (const tier of sortedTiers(product)) {
    if (quantity >= tier.minQty) found = tier;
  }
  return found;
}

/** Precio unitario que corresponde a una cantidad de piezas. */
export function getAppliedPrice(product: Product, quantity: number): AppliedPrice {
  const tier = activeTier(product, quantity);
  return tier
    ? { unitPrice: tier.price, priceType: 'mayoreo', tier }
    : { unitPrice: product.price, priceType: 'normal', tier: null };
}

/** El siguiente escalón que todavía no se alcanza (null si ya está en el último o no hay). */
export function nextTier(product: Product, quantity: number): PriceTier | null {
  return sortedTiers(product).find((tier) => tier.minQty > quantity) ?? null;
}

/** Piezas que faltan para el siguiente escalón (0 si no hay más). */
export function piecesToWholesale(product: Product, quantity: number): number {
  const next = nextTier(product, quantity);
  return next ? next.minQty - quantity : 0;
}