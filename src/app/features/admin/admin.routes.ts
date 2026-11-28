import { Routes } from '@angular/router';
import { adminGuard } from '../../core/admin.guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: 'login',
    title: 'Acceso · Alo Studio',
    loadComponent: () => import('./admin-login/admin-login').then((m) => m.AdminLogin),
  },
  {
    path: '',
    canActivate: [adminGuard],
    loadComponent: () => import('./admin-layout/admin-layout').then((m) => m.AdminLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'productos' },
      {
        path: 'productos',
        title: 'Productos · Administración',
        loadComponent: () =>
          import('./admin-products/admin-products').then((m) => m.AdminProducts),
      },
      {
        path: 'categorias',
        title: 'Categorías · Administración',
        loadComponent: () =>
          import('./admin-categories/admin-categories').then((m) => m.AdminCategories),
      },
    ],
  },
];