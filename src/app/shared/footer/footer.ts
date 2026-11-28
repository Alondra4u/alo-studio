import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_CONFIG } from '../../core/config';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
})
export class Footer {
  protected readonly config = APP_CONFIG;
  protected readonly whatsappUrl = `https://wa.me/${APP_CONFIG.whatsappNumber}`;
  protected readonly year = new Date().getFullYear();
}