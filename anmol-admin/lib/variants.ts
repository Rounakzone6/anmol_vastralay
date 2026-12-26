type Row = { color: string; sizes: string; stockQtys: string };
type Variant = { color: string; size?: string; stockQty: number };

export function parseVariants(rows: Row[], kind: 'SAREE' | 'STANDARD'):
  { variants: Variant[] } | { error: string } {
  const variants: Variant[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const color = row.color.trim();
    if (!color) return { error: 'Enter a color for each variant.' };
    const sizes = kind === 'SAREE' ? [undefined] :
      (row.sizes.trim() || 'Free Size').split(',').map(size => size.trim());
    const quantities = row.stockQtys.split(',').map(q => q.trim());
    if (quantities.length !== sizes.length || quantities.some(q => !/^\d+$/.test(q) || Number(q) > 2147483647))
      return { error: `Enter one non-negative whole stock count per size for ${color}.` };

    for (const [i, size] of sizes.entries()) {
      if (size === '') return { error: `Remove empty sizes for ${color}.` };
      const key = JSON.stringify([color, size]);
      if (seen.has(key)) return { error: `Duplicate variant for ${color} ${size ?? ''}.` };
      seen.add(key);
      variants.push({ color, size, stockQty: Number(quantities[i]) });
    }
  }
  return variants.length ? { variants } : { error: 'Enter at least one variant.' };
}
