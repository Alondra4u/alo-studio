import { Routes } from '@angular/router';
import { Home } from './features/home/home';
import { Catalog } from './features/catalog/catalog';
import { ProductDetail } from './features/product-detail/product-detail';
import { Cart } from './features/cart/cart';

export const routes: Routes = [
  { path: '', component: Home, title: 'Alo Studio · Ideas que toman forma' },
  { path: 'catalogo', component: Catalog, title: 'Catálogo · Alo Studio' },
  { path: 'producto/:slug', component: ProductDetail, title: 'Producto · Alo Studio' },
  { path: 'carrito', component: Cart, title: 'Carrito · Alo Studio' },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', redirectTo: '' },
];