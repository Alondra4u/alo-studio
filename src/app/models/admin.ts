import { PersonalizationType, ProductStatus } from './product';

export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  sortOrder: number;
  isActive: boolean;
  imageUrl: string | null;
}

export interface AdminProduct {
  id: number;
  slug: string;
  categoryId: number;
  name: string;
  price: number;
  wholesalePrice: number | null;
  wholesaleMinQty: number | null;
  status: ProductStatus;
  isActive: boolean;
  featured: boolean;
  personalizationType: PersonalizationType;
  imageUrl: string | null;
}