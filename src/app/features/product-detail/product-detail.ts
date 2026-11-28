import { Component, computed, inject, input, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { APP_CONFIG } from '../../core/config';
import { CartService } from '../../core/cart.service';
import { CatalogService } from '../../core/catalog.service';
import { countKeys, normalizeCustomText } from '../../core/customization';
import { getAppliedPrice, piecesToWholesale } from '../../core/pricing';
import { clampQuantity } from '../../core/quantity';
import { PRODUCT_STATUS_LABELS } from '../../models/product';
import { QuantityStepper } from '../../shared/quantity-stepper/quantity-stepper';
import { SmartImage } from '../../shared/smart-image/smart-image';

@Component({
  selector: 'app-product-detail',
  imports: [CurrencyPipe, RouterLink, QuantityStepper, SmartImage],
  templateUrl: './product-detail.html',
  styleUrl: './product-detail.css',
})
export class ProductDetail {
  private readonly catalog = inject(CatalogService);
  private readonly cart = inject(CartService);
  private addedTimer?: ReturnType<typeof setTimeout>;

  // Viene de la URL: /producto/:slug
  readonly slug = input.required<string>();

  protected readonly statusLabels = PRODUCT_STATUS_LABELS;
  protected readonly quantity = signal(1);
  protected readonly customText = signal('');
  protected readonly added = signal(false);

  protected readonly product = computed(() => this.catalog.findProductBySlug(this.slug()));

  protected readonly categoryPath = computed(() => {
    const product = this.product();
    return product ? this.catalog.categoryPath(product.categoryId) : [];
  });

  /** Datos del campo de nombre, o null si el producto no se personaliza con texto. */
  protected readonly personalization = computed(() => {
    const product = this.product();
    if (!product || product.personalizationType === 'none') return null;
    return {
      type: product.personalizationType,
      label: product.personalizationLabel ?? 'Nombre',
      maxLength: product.personalizationMaxLength ?? 30,
    };
  });

  protected readonly cleanText = computed(() => normalizeCustomText(this.customText()));
  protected readonly keysCount = computed(() => countKeys(this.cleanText()));

  /** Piezas que se agregarían: copias × teclas (o × 1 si no es por letra). */
  protected readonly piecesToAdd = computed(() => {
    const product = this.product();
    if (!product) return 0;
    const perUnit = product.personalizationType === 'per_character' ? this.keysCount() : 1;
    return perUnit * this.quantity();
  });

  protected readonly piecesInCart = computed(() => {
    const product = this.product();
    return product ? this.cart.piecesOf(product.id) : 0;
  });

  /** El mayoreo se cuenta con lo que ya hay en el carrito más lo que se va a agregar. */
  protected readonly appliedPrice = computed(() => {
    const product = this.product();
    if (!product) return null;
    return getAppliedPrice(product, this.piecesInCart() + this.piecesToAdd());
  });

  protected readonly missingForWholesale = computed(() => {
    const product = this.product();
    return product ? piecesToWholesale(product, this.piecesInCart() + this.piecesToAdd()) : 0;
  });

  protected readonly canAdd = computed(() => {
    const product = this.product();
    if (!product || product.status === 'agotado') return false;
    if (!this.personalization()) return true;
    return this.cleanText().length > 0 && this.piecesToAdd() > 0;
  });

  protected readonly whatsappUrl = computed(() => {
    const product = this.product();
    const message = product ? `Hola, me interesa: ${product.name}` : 'Hola';
    return `https://wa.me/${APP_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
  });

  protected pieceWord(count: number): string {
    const noun = this.product()?.personalizationType === 'per_character' ? 'tecla' : 'pieza';
    return count === 1 ? noun : `${noun}s`;
  }

  protected setQuantity(value: number): void {
    this.quantity.set(clampQuantity(value));
  }

  protected onTextInput(event: Event): void {
    this.customText.set((event.target as HTMLInputElement).value);
  }

  protected addToCart(): void {
    const product = this.product();
    if (!product || !this.canAdd()) return;

    const added = this.cart.add(product, this.quantity(), this.cleanText() || null);
    if (!added) return;

    this.added.set(true);
    clearTimeout(this.addedTimer);
    this.addedTimer = setTimeout(() => this.added.set(false), 1500);

    // Deja el campo listo para escribir el siguiente nombre.
    if (this.personalization()) {
      this.customText.set('');
    }
  }
}