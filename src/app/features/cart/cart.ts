import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { APP_CONFIG } from '../../core/config';
import { CartService } from '../../core/cart.service';
import {
  MAX_WHATSAPP_URL_LENGTH,
  buildOrderMessage,
  buildWhatsappUrl,
} from '../../core/whatsapp-order';
import { CartLine } from '../../models/cart';
import { QuantityStepper } from '../../shared/quantity-stepper/quantity-stepper';
import { SmartImage } from '../../shared/smart-image/smart-image';

@Component({
  selector: 'app-cart',
  imports: [CurrencyPipe, RouterLink, QuantityStepper, SmartImage],
  templateUrl: './cart.html',
  styleUrl: './cart.css',
})
export class Cart {
  protected readonly cart = inject(CartService);

  protected readonly customerName = signal('');
  protected readonly notes = signal('');

  protected readonly whatsappUrl = computed(() => {
    const message = buildOrderMessage({
      lines: this.cart.lines(),
      customerName: this.customerName(),
      notes: this.notes(),
      totalPieces: this.cart.totalPieces(),
      total: this.cart.total(),
      totalSavings: this.cart.totalSavings(),
    });
    return buildWhatsappUrl(APP_CONFIG.whatsappNumber, message);
  });

  protected readonly tooLong = computed(
    () => this.whatsappUrl().length > MAX_WHATSAPP_URL_LENGTH,
  );

  protected isPerCharacter(line: CartLine): boolean {
    return line.product.personalizationType === 'per_character';
  }

  protected pieceWord(line: CartLine, count: number): string {
    const noun = this.isPerCharacter(line) ? 'tecla' : 'pieza';
    return count === 1 ? noun : `${noun}s`;
  }

  protected onNameInput(event: Event): void {
    this.customerName.set((event.target as HTMLInputElement).value);
  }

  protected onNotesInput(event: Event): void {
    this.notes.set((event.target as HTMLTextAreaElement).value);
  }

  protected clearCart(): void {
    if (confirm('¿Quieres vaciar el carrito?')) {
      this.cart.clear();
    }
  }
}