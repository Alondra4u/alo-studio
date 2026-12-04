import { Component, computed, input, output } from '@angular/core';
import { MAX_TIERS, TierForm, emptyTier } from '../../../../core/product-form';

@Component({
  selector: 'app-tiers-editor',
  templateUrl: './tiers-editor.html',
  styleUrl: './tiers-editor.css',
})
export class TiersEditor {
  readonly tiers = input.required<TierForm[]>();
  /** Precio normal tal como está escrito en el formulario, para armar la vista previa. */
  readonly basePrice = input<string>('');
  readonly tiersChange = output<TierForm[]>();

  protected readonly max = MAX_TIERS;

  /** Resumen en vivo de cómo quedarán los precios (solo con los escalones ya completos). */
  protected readonly preview = computed(() => {
    const toNumber = (value: string): number | null => {
      const text = value.trim().replace(',', '.');
      if (text === '') return null;
      const number = Number(text);
      return Number.isFinite(number) ? number : null;
    };

    const rows = this.tiers()
      .map((tier) => ({ qty: toNumber(tier.minQty), price: toNumber(tier.price) }))
      .filter(
        (row): row is { qty: number; price: number } =>
          row.qty !== null && Number.isInteger(row.qty) && row.qty >= 2 && row.price !== null,
      )
      .sort((a, b) => a.qty - b.qty);

    if (rows.length === 0) return [];

    const money = (value: number): string => '$' + value.toLocaleString('es-MX');
    const lines: string[] = [];

    const base = toNumber(this.basePrice());
    if (base !== null) {
      lines.push(`1 a ${rows[0].qty - 1} piezas: ${money(base)}`);
    }

    rows.forEach((row, index) => {
      const next = rows[index + 1];
      const range = next ? `${row.qty} a ${next.qty - 1} piezas` : `${row.qty} o más piezas`;
      lines.push(`${range}: ${money(row.price)}`);
    });
    return lines;
  });

  protected add(): void {
    if (this.tiers().length >= MAX_TIERS) return;
    this.tiersChange.emit([...this.tiers(), emptyTier()]);
  }

  protected remove(id: string): void {
    this.tiersChange.emit(this.tiers().filter((tier) => tier.id !== id));
  }

  protected update(id: string, field: 'minQty' | 'price', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.tiersChange.emit(
      this.tiers().map((tier) => (tier.id === id ? { ...tier, [field]: value } : tier)),
    );
  }
}