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
        path: 'productos/nuevo',
        title: 'Nuevo producto · Administración',
        loadComponent: () =>
          import('./admin-product-form/admin-product-form').then((m) => m.AdminProductForm),
      },
      {
        path: 'productos/:id',
        title: 'Editar producto · Administración',
        loadComponent: () =>
          import('./admin-product-form/admin-product-form').then((m) => m.AdminProductForm),
      },
      {
        path: 'categorias',
        title: 'Categorías · Administración',
        loadComponent: () =>
          import('./admin-categories/admin-categories').then((m) => m.AdminCategories),
      },
      {
        path: 'categorias/nueva',
        title: 'Nueva categoría · Administración',
        loadComponent: () =>
          import('./admin-category-form/admin-category-form').then((m) => m.AdminCategoryForm),
      },
      {
        path: 'categorias/:id',
        title: 'Editar categoría · Administración',
        loadComponent: () =>
          import('./admin-category-form/admin-category-form').then((m) => m.AdminCategoryForm),
      },
    ],
  },
];