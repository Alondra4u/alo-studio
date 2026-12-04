import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { CartItem, CartLine } from '../models/cart';
import { Product } from '../models/product';
import { CatalogService } from './catalog.service';
import { cartLineKey, countKeys, normalizeCustomText } from './customization';
import { getAppliedPrice, nextTier, piecesToWholesale } from './pricing';
import { clampQuantity } from './quantity';

const STORAGE_KEY = 'alo-studio-cart-v2';

/** Piezas que representa una unidad: una tecla por letra, o 1 pieza en los demás productos. */
function piecesPerUnit(product: Product, customText: string | null): number {
  return product.personalizationType === 'per_character' ? countKeys(customText ?? '') : 1;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly catalog = inject(CatalogService);
  private readonly items = signal<CartItem[]>(this.load());

  /** Filas del carrito con precio, subtotal y ahorro calculados. */
  readonly lines = computed<CartLine[]>(() => {
    const products = this.catalog.products();

    // 1) Filas válidas, con sus piezas
    const drafts = this.items().flatMap((item) => {
      const product = products.find((candidate) => candidate.id === item.productId);
      if (!product) return [];

      // Con presentaciones, la fila debe apuntar a una presentación que todavía exista.
      const hasVariants = product.variants.length > 0;
      const variant = hasVariants
        ? (product.variants.find((candidate) => candidate.id === item.variantId) ?? null)
        : null;
      if (hasVariants && !variant) return [];

      const needsText = !hasVariants && product.personalizationType !== 'none';
      const customText = needsText ? item.customText : null;
      if (needsText && !customText) return [];

      const perUnit = piecesPerUnit(product, customText);
      return [{ product, item, variant, customText, perUnit, pieces: perUnit * item.quantity }];
    });

    // 2) El mayoreo se cuenta con todas las piezas del mismo producto
    const totalsByProduct = new Map<number, number>();
    for (const draft of drafts) {
      totalsByProduct.set(
        draft.product.id,
        (totalsByProduct.get(draft.product.id) ?? 0) + draft.pieces,
      );
    }

    // 3) Precio, subtotal y ahorro de cada fila
    return drafts.map((draft) => {
      const key = cartLineKey(draft.product.id, draft.customText, draft.variant?.id ?? null);

      // Una presentación tiene precio fijo: no aplica mayoreo.
      if (draft.variant) {
        const unitPrice = draft.variant.price;
        return {
          key,
          product: draft.product,
          variant: draft.variant,
          quantity: draft.item.quantity,
          customText: draft.customText,
          piecesPerUnit: draft.perUnit,
          pieces: draft.pieces,
          unitPrice,
          priceType: 'normal' as const,
          subtotal: unitPrice * draft.pieces,
          savings: 0,
          piecesToWholesale: 0,
          nextTierPrice: null,
        };
      }

      const productPieces = totalsByProduct.get(draft.product.id) ?? 0;
      const { unitPrice, priceType } = getAppliedPrice(draft.product, productPieces);

      return {
        key,
        product: draft.product,
        variant: null,
        quantity: draft.item.quantity,
        customText: draft.customText,
        piecesPerUnit: draft.perUnit,
        pieces: draft.pieces,
        unitPrice,
        priceType,
        subtotal: unitPrice * draft.pieces,
        savings: (draft.product.price - unitPrice) * draft.pieces,
        piecesToWholesale: piecesToWholesale(draft.product, productPieces),
        nextTierPrice: nextTier(draft.product, productPieces)?.price ?? null,
      };
    });
  });

  readonly isEmpty = computed(() => this.lines().length === 0);

  /** Cantidad de artículos (para el número del menú). */
  readonly itemCount = computed(() =>
    this.lines().reduce((sum, line) => sum + line.quantity, 0),
  );

  /** Piezas totales: las teclas cuentan como piezas. */
  readonly totalPieces = computed(() =>
    this.lines().reduce((sum, line) => sum + line.pieces, 0),
  );

  readonly total = computed(() => this.lines().reduce((sum, line) => sum + line.subtotal, 0));

  readonly totalSavings = computed(() =>
    this.lines().reduce((sum, line) => sum + line.savings, 0),
  );

  constructor() {
    // Guarda el carrito en el navegador cada vez que cambia.
    effect(() => {
      const value = JSON.stringify(this.items());
      try {
        localStorage.setItem(STORAGE_KEY, value);
      } catch {
        // Si el navegador no permite guardar, el carrito sigue funcionando en memoria.
      }
    });
  }

  /** Piezas que ya hay en el carrito de un producto (sumando todas sus filas). */
  piecesOf(productId: number): number {
    return this.lines()
      .filter((line) => line.product.id === productId)
      .reduce((sum, line) => sum + line.pieces, 0);
  }

  /** Agrega un producto. Devuelve false si no se pudo (agotado, falta el nombre o la presentación). */
  add(
    product: Product,
    quantity = 1,
    customText: string | null = null,
    variantId: string | null = null,
  ): boolean {
    if (product.status === 'agotado') return false;

    let text: string | null = null;
    let variant: string | null = null;

    if (product.variants.length > 0) {
      const chosen = product.variants.find((candidate) => candidate.id === variantId);
      if (!chosen) return false;
      variant = chosen.id;
    } else if (product.personalizationType !== 'none') {
      const maxLength = product.personalizationMaxLength ?? 30;
      text = normalizeCustomText(customText ?? '').slice(0, maxLength).trim();
      if (!text || piecesPerUnit(product, text) === 0) return false;
    }

    const key = cartLineKey(product.id, text, variant);

    this.items.update((items) => {
      const exists = items.some(
        (item) => cartLineKey(item.productId, item.customText, item.variantId) === key,
      );

      if (exists) {
        return items.map((item) =>
          cartLineKey(item.productId, item.customText, item.variantId) === key
            ? { ...item, quantity: clampQuantity(item.quantity + quantity) }
            : item,
        );
      }
      return [
        ...items,
        { productId: product.id, quantity: clampQuantity(quantity), customText: text, variantId: variant },
      ];
    });
    return true;
  }

  setQuantity(key: string, quantity: number): void {
    const safeQuantity = clampQuantity(quantity);
    this.items.update((items) =>
      items.map((item) =>
        cartLineKey(item.productId, item.customText, item.variantId) === key
          ? { ...item, quantity: safeQuantity }
          : item,
      ),
    );
  }

  remove(key: string): void {
    this.items.update((items) =>
      items.filter((item) => cartLineKey(item.productId, item.customText, item.variantId) !== key),
    );
  }

  clear(): void {
    this.items.set([]);
  }

  private load(): CartItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];

      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      return parsed
        .filter(
          (item) => typeof item?.productId === 'number' && typeof item?.quantity === 'number',
        )
        .map((item) => ({
          productId: item.productId as number,
          quantity: clampQuantity(item.quantity as number),
          customText: typeof item.customText === 'string' ? item.customText : null,
          variantId: typeof item.variantId === 'string' ? item.variantId : null,
        }));
    } catch {
      return [];
    }
  }
}