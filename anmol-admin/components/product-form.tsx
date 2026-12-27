'use client';

import type { Results } from '@/lib/trpc';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ProductImageUpload, type ProductImageSlot } from '@/components/product-image-upload';
import { Button, Card } from '@/components/ui';
import { trpc } from '@/lib/trpc';
import { Save, X, Package, Image as ImageIcon } from 'lucide-react';
import { toast } from 'sonner';

import { ProductBasicInfo } from '@/components/product-form-sections/product-basic-info';
import { ProductPricing } from '@/components/product-form-sections/product-pricing';
import { ProductVariants, type VariantGroupRow } from '@/components/product-form-sections/product-variants';
import { ProductOrganization } from '@/components/product-form-sections/product-organization';
import { parseVariants } from '@/lib/variants';

type ProductFormProps = {
  productId?: string;
};
type StoredVariant = { id: string; size: string | null; color: string; stockQty: number };

export function ProductForm({ productId }: ProductFormProps) {
  const { data: product, isLoading, isError } = trpc.product.getById.useQuery(
    { id: productId! },
    { enabled: Boolean(productId) },
  );

  if (productId && isLoading) return <p role="status">Loading product…</p>;
  if (productId && (isError || !product)) return <p role="alert">Product unavailable. Return to the catalogue and try again.</p>;
  return <ProductEditor key={productId ?? 'new'} productId={productId} product={product}/>;
}

function ProductEditor({ productId, product }: ProductFormProps & { product?: Results['product']['getById'] }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const isEdit = Boolean(productId);
  // Use the snapshot that populated the form, even when React Query refetches.
  const [original] = useState(product);

  const { data: categories } = trpc.category.list.useQuery({});
  const [name, setName] = useState(product ? product.name : '');
  const [brand, setBrand] = useState(product ? product.brand ?? '' : '');
  const [categoryId, setCategoryId] = useState(product ? product.categoryId : '');
  const [subcategoryId, setSubcategoryId] = useState(product ? product.subcategoryId ?? '' : '');

  const [kind, setKind] = useState<'SAREE' | 'STANDARD'>(product ? product.kind : 'STANDARD');
  const [metaTitle, setMetaTitle] = useState(product ? product.metaTitle ?? '' : '');
  const [metaDescription, setMetaDescription] = useState(product ? product.metaDescription ?? '' : '');
  const [description, setDescription] = useState(product ? product.description ?? '' : '');
  const [netPrice, setNetPrice] = useState(product ? String(product.netPrice) : '');
  const [discountPercent, setDiscountPercent] = useState(product ? String(product.discountPercent) : '0');
  const [allowsExtraSaya, setAllowsExtraSaya] = useState(product ? product.allowsExtraSaya : false);
  const [extraSayaPrice, setExtraSayaPrice] = useState(product ? product.extraSayaPrice != null ? String(product.extraSayaPrice) : '' : '');
  const [variants, setVariants] = useState<VariantGroupRow[]>(() => {
    if (!product) return [{ color: '', sizes: '', stockQtys: '' }];
    if (product.kind === 'SAREE') {
      const mapped = product.variants.map((v: import('@/lib/trpc').ProductRow['variants'][number]) => ({
        color: v.color,
        sizes: '',
        stockQtys: String(v.stockQty),
      }));
      return (mapped.length > 0 ? mapped : [{ color: '', sizes: '', stockQtys: '' }]);
    } else {
      const grouped = new Map<string, { sizes: string[]; stockQtys: number[] }>();
      product.variants.forEach((v: import('@/lib/trpc').ProductRow['variants'][number]) => {
        if (!v.size) return;
        if (!grouped.has(v.color)) {
          grouped.set(v.color, { sizes: [], stockQtys: [] });
        }
        const g = grouped.get(v.color)!;
        g.sizes.push(v.size);
        g.stockQtys.push(v.stockQty);
      });
      const mapped = Array.from(grouped.entries()).map(([color, data]) => ({
        color,
        sizes: data.sizes.join(', '),
        stockQtys: data.stockQtys.join(', '),
      }));
      return (mapped.length > 0 ? mapped : [{ color: '', sizes: '', stockQtys: '' }]);
    }
  });
  const [images, setImages] = useState<(ProductImageSlot | null)[]>(() => {
    if (!product) return [null,null,null,null];
    const slots: (ProductImageSlot | null)[] = [null, null, null, null];
    product.images.forEach((img: {url:string;publicId?:string|null;altText?:string|null}, i: number) => {
      if (i < 4) {
        slots[i] = {
          url: img.url,
          publicId: img.publicId ?? undefined,
          preview: img.url,
          altText: img.altText ?? '',
        };
      }
    });
    return slots;
  });
  const [imageError, setImageError] = useState<string | null>(null);

  const create = trpc.product.create.useMutation({
    onSuccess: () => {
      utils.product.list.invalidate();
      utils.product.getOutOfStockVariants.invalidate();
      utils.dashboard.getStats.invalidate();
      utils.dashboard.getCategoryInventory.invalidate();
      toast.success('Product added successfully!');
      
      // Reset form fields
      setName('');
      setBrand('');
      setCategoryId('');
      setSubcategoryId('');

      setKind('STANDARD');
      setMetaTitle('');
      setMetaDescription('');
      setDescription('');
      setNetPrice('');
      setDiscountPercent('0');
      setAllowsExtraSaya(false);
      setExtraSayaPrice('');
      setVariants([{ color: '', sizes: '', stockQtys: '' }]);
      setImages([null, null, null, null]);
      setImageError(null);
      
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to create product');
    }
  });
  const update = trpc.product.update.useMutation({
    onSuccess: () => {
      utils.product.list.invalidate();
      utils.product.getById.invalidate({ id: productId! });
      utils.product.getOutOfStockVariants.invalidate();
      utils.dashboard.getStats.invalidate();
      utils.dashboard.getCategoryInventory.invalidate();
      toast.success('Product updated successfully!');
      router.push('/products');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to update product');
    }
  });

  function buildImageUrls() {
    return images
      .filter((img): img is ProductImageSlot => img != null && Boolean(img.url))
      .map((img, i) => ({
        url: img.url,
        publicId: img.publicId,
        altText: img.altText || undefined,
        sortOrder: i,
      }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImageError(null);

    if (!name.trim()) {
      toast.error('Please enter a product name');
      return;
    }

    if (!categoryId) {
      toast.error('Please select a category');
      return;
    }

    const priceNum = Number(netPrice);
    if (!netPrice || isNaN(priceNum) || priceNum <= 0) {
      toast.error('Please enter a valid price greater than ₹0');
      return;
    }

    const imageUrls = buildImageUrls();
    if (imageUrls.length === 0) {
      setImageError('Please upload the main product image (image 1)');
      toast.error('Please upload at least the main product image (image 1)');
      return;
    }

    const parsed = parseVariants(variants, kind);
    if ('error' in parsed) {
      toast.error(parsed.error);
      return;
    }
    const unchanged = original && kind === original.kind &&
      original.variants.length === parsed.variants.length &&
      parsed.variants.every(row => original.variants.some((v: StoredVariant) =>
        v.color === row.color && (v.size ?? undefined) === row.size && v.stockQty === row.stockQty));
    const sameImages = original && original.images.length === imageUrls.length &&
      imageUrls.every((image, i) => image.url === original.images[i].url &&
        (original.images[i].altText || undefined) === image.altText);

    const payload = {
      name: name.trim(),
      brand: brand?.trim() || undefined,
      categoryId,
      subcategoryId: subcategoryId || null,

      kind,
      description: description?.trim() || null,
      metaTitle: metaTitle?.trim() || null,
      metaDescription: metaDescription?.trim() || null,
      netPrice: priceNum,
      discountPercent: Number(discountPercent) || 0,
      allowsExtraSaya: kind === 'SAREE' ? allowsExtraSaya : false,
      extraSayaPrice:
        kind === 'SAREE' && allowsExtraSaya && extraSayaPrice
          ? Number(extraSayaPrice)
          : undefined,
      variants: unchanged ? undefined : parsed.variants,
      imageUrls: sameImages ? undefined : imageUrls,
    };

    if (isEdit) {
      update.mutate({
        id: productId!,
        ...payload,
        expectedVariants: unchanged ? undefined : original?.variants.map(({ id, stockQty }: StoredVariant) => ({ id, stockQty })),
      });
    } else {
      create.mutate(payload);
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <form onSubmit={handleSubmit} className="pb-16 max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
      {/* Header Actions */}
      <div className="sticky top-[80px] lg:top-6 z-30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white/80 backdrop-blur-xl p-6 rounded-3xl shadow-sm border border-slate-200/60 transition-all">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-indigo-200">
            <Package size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">
              {isEdit ? 'Edit Product' : 'Create New Product'}
            </h2>
            <p className="text-slate-500 text-sm font-medium mt-0.5">
              {isEdit ? 'Update product details, pricing, and variants.' : 'Add a new product to your storefront catalog.'}
            </p>
          </div>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <Button type="button" variant="outline" onClick={() => router.back()} className="flex-1 sm:flex-none border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-all font-semibold">
            <X size={16} className="mr-2" />
            Cancel
          </Button>
          <Button type="submit" disabled={pending} className="flex-1 sm:flex-none bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-md hover:shadow-lg hover:-translate-y-0.5 rounded-xl transition-all font-bold">
            <Save size={16} className="mr-2" />
            {pending ? 'Saving…' : 'Save Product'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Main Content Column (Left - 2/3) */}
        <div className="xl:col-span-2 space-y-8">
          <ProductBasicInfo
            name={name}
            setName={setName}
            brand={brand}
            setBrand={setBrand}
            metaTitle={metaTitle}
            setMetaTitle={setMetaTitle}
            metaDescription={metaDescription}
            setMetaDescription={setMetaDescription}
            description={description}
            setDescription={setDescription}
            imageUrl={images[0]?.url}
            categoryId={categoryId}
            categories={categories || []}
          />

          <Card className="p-8 rounded-3xl border-slate-200/60 shadow-sm">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-sky-100 text-sky-700 rounded-xl">
                <ImageIcon size={20} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 tracking-tight">Media Gallery</h3>
            </div>
            <ProductImageUpload
              value={images}
              onChange={setImages}
              error={imageError}
            />
          </Card>

          <ProductVariants
            variants={variants}
            setVariants={setVariants}
            kind={kind}
          />
        </div>

        {/* Sidebar Column (Right - 1/3) */}
        <div className="space-y-8">
          <ProductOrganization
            kind={kind}
            setKind={setKind}
            categoryId={categoryId}
            setCategoryId={setCategoryId}
            subcategoryId={subcategoryId}
            setSubcategoryId={setSubcategoryId}

            categories={categories || []}
            setVariants={setVariants}
          />

          <ProductPricing
            netPrice={netPrice}
            setNetPrice={setNetPrice}
            discountPercent={discountPercent}
            setDiscountPercent={setDiscountPercent}
            kind={kind}
            allowsExtraSaya={allowsExtraSaya}
            setAllowsExtraSaya={setAllowsExtraSaya}
            extraSayaPrice={extraSayaPrice}
            setExtraSayaPrice={setExtraSayaPrice}
          />
        </div>
      </div>
    </form>
  );
}
