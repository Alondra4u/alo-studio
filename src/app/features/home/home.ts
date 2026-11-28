import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_CONFIG } from '../../core/config';
import { CatalogService } from '../../core/catalog.service';
import { ProductCard } from '../../shared/product-card/product-card';
import { SmartImage } from '../../shared/smart-image/smart-image';

@Component({
  selector: 'app-home',
  imports: [RouterLink, ProductCard, SmartImage],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly catalog = inject(CatalogService);

  protected readonly whatsappUrl = `https://wa.me/${APP_CONFIG.whatsappNumber}`;
  protected readonly categories = this.catalog.topLevelCategories;
  protected readonly featuredProducts = this.catalog.featuredProducts;

  protected readonly customSteps = [
    { title: 'Elige un producto', text: 'Busca en el catálogo uno marcado como personalizable.' },
    { title: 'Cuéntanos tu idea', text: 'Colores, nombre o el detalle que imaginas.' },
    { title: 'Lo imprimimos para ti', text: 'Te confirmamos precio y tiempo, y lo hacemos bajo pedido.' },
  ];

  protected readonly advantages = [
    { glyph: '✧', title: 'Diseños originales', text: 'Piezas pensadas y creadas con identidad propia.' },
    { glyph: '✿', title: 'Productos personalizables', text: 'Ajustamos colores y detalles a tu idea.' },
    { glyph: '✦', title: 'Hechos bajo pedido', text: 'Cada pieza se imprime con cuidado para ti.' },
    { glyph: '♡', title: 'Atención directa', text: 'Hablas directamente con quien crea tu pedido.' },
  ];
}