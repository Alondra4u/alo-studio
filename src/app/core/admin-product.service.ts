import { Injectable, inject } from '@angular/core';
import { AdminCatalogService } from './admin-catalog.service';
import {
  PRODUCT_DETAIL_COLUMNS,
  ProductDetailRow,
  ProductForm,
  formFromRow,
  toPayload,
} from './product-form';
import { supabase } from './supabase.client';

export type LoadProductResult =
  | { status: 'ok'; form: ProductForm }
  | { status: 'notfound' }
  | { status: 'error' };

export interface SaveResult {
  ok: boolean;
  message?: string;
}

function describeError(error: { code?: string }): string {
  switch (error.code) {
    case '23505':
      return 'Ya existe otro producto con ese enlace. Cambia el campo "Enlace".';
    case '23514':
      return 'Algún dato no cumple las reglas de la base de datos. Revisa el mayoreo y la personalización.';
    case '23503':
      return 'La categoría elegida no existe.';
    case '42501':
      return 'No tienes permiso para guardar. Cierra sesión y vuelve a entrar.';
    default:
      return 'No se pudo guardar. Inténtalo de nuevo.';
  }
}

@Injectable({ providedIn: 'root' })
export class AdminProductService {
  private readonly catalog = inject(AdminCatalogService);

  async get(id: number): Promise<LoadProductResult> {
    try {
      const { data, error } = await supabase
        .from('products')
        .select(PRODUCT_DETAIL_COLUMNS)
        .eq('id', id)
        .maybeSingle();

      if (error) {
        console.error('Error al cargar el producto:', error);
        return { status: 'error' };
      }
      if (!data) {
        return { status: 'notfound' };
      }
      return { status: 'ok', form: formFromRow(data as unknown as ProductDetailRow) };
    } catch (error) {
      console.error('Error al cargar el producto:', error);
      return { status: 'error' };
    }
  }

  async create(form: ProductForm): Promise<SaveResult> {
    try {
      const { data, error } = await supabase
        .from('products')
        .insert(toPayload(form))
        .select('id');

      if (error) {
        console.error('Error al crear el producto:', error);
        return { ok: false, message: describeError(error) };
      }
      if (!data || data.length === 0) {
        return { ok: false, message: describeError({ code: '42501' }) };
      }

      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al crear el producto:', error);
      return { ok: false, message: describeError({}) };
    }
  }

  async update(id: number, form: ProductForm): Promise<SaveResult> {
    try {
      const { data, error } = await supabase
        .from('products')
        .update(toPayload(form))
        .eq('id', id)
        .select('id');

      if (error) {
        console.error('Error al guardar el producto:', error);
        return { ok: false, message: describeError(error) };
      }
      // Sin error pero sin filas: la base de datos no permitió el cambio.
      if (!data || data.length === 0) {
        return { ok: false, message: describeError({ code: '42501' }) };
      }

      await this.catalog.load();
      return { ok: true };
    } catch (error) {
      console.error('Error al guardar el producto:', error);
      return { ok: false, message: describeError({}) };
    }
  }
}