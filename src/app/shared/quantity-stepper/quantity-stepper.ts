import { Component, input, output } from '@angular/core';
import { MAX_QUANTITY, clampQuantity } from '../../core/quantity';

@Component({
  selector: 'app-quantity-stepper',
  templateUrl: './quantity-stepper.html',
  styleUrl: './quantity-stepper.css',
})
export class QuantityStepper {
  readonly quantity = input.required<number>();
  readonly quantityChange = output<number>();

  protected readonly max = MAX_QUANTITY;

  protected decrease(): void {
    this.quantityChange.emit(clampQuantity(this.quantity() - 1));
  }

  protected increase(): void {
    this.quantityChange.emit(clampQuantity(this.quantity() + 1));
  }

  protected onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const next = clampQuantity(input.valueAsNumber);
    this.quantityChange.emit(next);
    input.value = String(next);
  }
}