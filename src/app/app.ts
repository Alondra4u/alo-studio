import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CatalogService } from './core/catalog.service';
import { Navbar } from './shared/navbar/navbar';
import { Footer } from './shared/footer/footer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar, Footer],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly catalog = inject(CatalogService);
}