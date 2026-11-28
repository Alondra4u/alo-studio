import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_CONFIG } from '../../core/config';
import { CartService } from '../../core/cart.service';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class Navbar {
  private readonly cart = inject(CartService);

  protected readonly brandName = APP_CONFIG.brandName;
  protected readonly slogan = APP_CONFIG.slogan;
  protected readonly whatsappUrl = `https://wa.me/${APP_CONFIG.whatsappNumber}`;
  protected readonly menuOpen = signal(false);
  protected readonly cartCount = this.cart.itemCount;

  protected toggleMenu(): void {
    this.menuOpen.set(!this.menuOpen());
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }
}