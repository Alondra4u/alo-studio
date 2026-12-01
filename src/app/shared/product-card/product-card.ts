import { Component, computed, inject, input, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/cart.service';
import { PRODUCT_STATUS_LABELS, Product } from '../../models/product';
import { SmartImage } from '../smart-image/smart-image';

@Component({
  selector: 'app-product-card',
  imports: [CurrencyPipe, RouterLink, SmartImage],
  templateUrl: './product-card.html',
  styleUrl: './product-card.css',
})
export class ProductCard {
  private readonly cart = inject(CartService);
  private addedTimer?: ReturnType<typeof setTimeout>;

  readonly product = input.required<Product>();

  protected readonly statusLabels = PRODUCT_STATUS_LABELS;
  protected readonly added = signal(false);

  protected readonly hasVariants = computed(() => this.product().variants.length > 0);
  protected readonly needsPersonalization = computed(
    () => this.product().personalizationType !== 'none',
  );
  protected readonly perCharacter = computed(
    () => this.product().personalizationType === 'per_character',
  );

  protected addToCart(): void {
    if (!this.cart.add(this.product())) return;

    this.added.set(true);
    clearTimeout(this.addedTimer);
    this.addedTimer = setTimeout(() => this.added.set(false), 1500);
  }
}