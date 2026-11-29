export interface TreeNode {
  id: number;
  parentId: number | null;
  name: string;
  sortOrder: number;
}

export interface OrderedCategory<T extends TreeNode> {
  category: T;
  depth: number;
  /** Ruta completa, por ejemplo: "Llaveros › Clickers". */
  label: string;
}

function bySortOrder(a: TreeNode, b: TreeNode): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es');
}

/** Hijos directos de una categoría (o las principales si parentId es null), ya ordenados. */
export function childrenOf<T extends TreeNode>(categories: T[], parentId: number | null): T[] {
  return categories.filter((category) => category.parentId === parentId).sort(bySortOrder);
}

/** La categoría indicada y todas sus subcategorías, a cualquier nivel. */
export function descendantIds(categories: TreeNode[], id: number): number[] {
  const ids = [id];
  for (const child of childrenOf(categories, id)) {
    ids.push(...descendantIds(categories, child.id));
  }
  return ids;
}

/** Ruta desde la categoría principal hasta la indicada. */
export function categoryPath<T extends TreeNode>(categories: T[], id: number): T[] {
  const path: T[] = [];
  let current = categories.find((category) => category.id === id);

  while (current) {
    path.unshift(current);
    const parentId: number | null = current.parentId;
    current = parentId === null ? undefined : categories.find((category) => category.id === parentId);
  }
  return path;
}

/** Todas las categorías en orden de árbol (cada principal seguida de sus subcategorías). */
export function flattenCategories<T extends TreeNode>(categories: T[]): OrderedCategory<T>[] {
  const result: OrderedCategory<T>[] = [];

  const visit = (parentId: number | null, parentLabel: string, depth: number): void => {
    for (const category of childrenOf(categories, parentId)) {
      const label = parentLabel ? `${parentLabel} › ${category.name}` : category.name;
      result.push({ category, depth, label });
      visit(category.id, label, depth + 1);
    }
  };

  visit(null, '', 0);
  return result;
}