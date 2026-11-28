import { Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'app-smart-image',
  templateUrl: './smart-image.html',
  styleUrl: './smart-image.css',
})
export class SmartImage {
  readonly src = input<string | null>(null);
  readonly alt = input.required<string>();
  readonly label = input<string>('');
  readonly loading = input<'lazy' | 'eager'>('lazy');

  protected readonly failedSrc = signal<string | null>(null);
  protected readonly showImage = computed(() => !!this.src() && this.failedSrc() !== this.src());
}