import { Component, input, output } from '@angular/core';
import { MAX_VARIANTS, VariantForm, emptyVariant } from '../../../../core/product-form';

@Component({
  selector: 'app-variants-editor',
  templateUrl: './variants-editor.html',
  styleUrl: './variants-editor.css',
})
export class VariantsEditor {
  readonly variants = input.required<VariantForm[]>();
  readonly variantsChange = output<VariantForm[]>();

  protected readonly max = MAX_VARIANTS;

  protected add(): void {
    if (this.variants().length >= MAX_VARIANTS) return;
    this.variantsChange.emit([...this.variants(), emptyVariant()]);
  }

  protected remove(id: string): void {
    if (this.variants().length <= 1) return;
    this.variantsChange.emit(this.variants().filter((variant) => variant.id !== id));
  }

  protected update(id: string, field: 'name' | 'price', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.variantsChange.emit(
      this.variants().map((variant) => (variant.id === id ? { ...variant, [field]: value } : variant)),
    );
  }

  /** Sube (-1) o baja (+1) una presentación en la lista. */
  protected move(index: number, direction: -1 | 1): void {
    const target = index + direction;
    const list = [...this.variants()];
    if (target < 0 || target >= list.length) return;

    [list[index], list[target]] = [list[target], list[index]];
    this.variantsChange.emit(list);
  }
}