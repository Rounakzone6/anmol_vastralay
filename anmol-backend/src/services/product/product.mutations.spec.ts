import { ProductMutations } from './product.mutations';

jest.mock('@backend/config/redis.config', () => ({
  redis: { scanStream: () => [] },
}));

const current = {
  id: 'v1',
  color: 'red',
  size: 'S',
  sizeKey: 'S',
  stockQty: 4,
  sku: '123',
};
const image = { url: 'https://example.com/avatar.jpg', publicId: 'pic' };
const setup = () => {
  const product = {
    id: 'p',
    kind: 'STANDARD',
    netPrice: 30,
    images: [image],
    variants: [current],
  };
  const tx = {
    product: {
      update: jest.fn(),
      findUnique: jest.fn().mockResolvedValue(product),
    },
    productVariant: {
      findMany: jest.fn().mockResolvedValue([current]),
      create: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      updateManyAndReturn: jest.fn().mockResolvedValue([current]),
    },
    productImage: {
      findMany: jest.fn().mockResolvedValue([image]),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };
  const prisma = {
    ...tx,
    $primary: () => tx,
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  };
  const cloud = { deleteImage: jest.fn() };
  return {
    ...tx,
    cloud,
    service: new ProductMutations(prisma as never, cloud as never),
  };
};

it('updates matching stock without disrupting the variant ID or clearing a SKU', async () => {
  const { service, productVariant } = setup();
  await service.update(
    { id: 'p', variants: [{ color: 'red', size: 'S', stockQty: 7 }] },
    '',
  );
  expect(productVariant.updateMany).toHaveBeenCalledWith({
    where: { id: 'v1', stockQty: 4 },
    data: { stockQty: 7, sku: undefined },
  });
  expect(productVariant.deleteMany).not.toHaveBeenCalled();
  expect(productVariant.create).not.toHaveBeenCalled();
});

it('rejects stock edits based on an outdated inventory snapshot', async () => {
  const { service, productVariant } = setup();
  await expect(
    service.update(
      {
        id: 'p',
        expectedVariants: [{ id: 'v1', stockQty: 5 }],
        variants: [current],
      },
      '',
    ),
  ).rejects.toThrow('Inventory changed');
  expect(productVariant.updateMany).not.toHaveBeenCalled();
});

it('prevents removal of variants used in existing carts or orders', async () => {
  const { service, productVariant } = setup();
  await expect(
    service.update(
      { id: 'p', variants: [{ color: 'blue', size: 'M', stockQty: 3 }] },
      '',
    ),
  ).rejects.toThrow('in use');
  expect(productVariant.deleteMany).toHaveBeenCalledWith({
    where: {
      id: 'v1',
      stockQty: 4,
      cartItems: { none: {} },
      orderItems: { none: {} },
    },
  });
});

it('keeps existing Cloudinary assets and alt text on edits', async () => {
  const { service, productImage, cloud } = setup();
  await service.update(
    { id: 'p', imageUrls: [{ url: image.url, altText: 'red kurta' }] },
    '',
  );
  expect(cloud.deleteImage).not.toHaveBeenCalled();
  expect(productImage.createMany).toHaveBeenCalledWith({
    data: [{ ...image, productId: 'p', sortOrder: 0, altText: 'red kurta' }],
  });
});

it('does not delete an image when the database update fails', async () => {
  const { service, productImage, cloud } = setup();
  productImage.createMany.mockRejectedValue(new Error('rollback'));
  await expect(
    service.update(
      { id: 'p', imageUrls: [{ url: 'https://example.com/new.jpg' }] },
      '',
    ),
  ).rejects.toThrow('rollback');
  expect(cloud.deleteImage).not.toHaveBeenCalled();
});

it('adjusts stock atomically and refuses to oversell', async () => {
  const { service, productVariant } = setup();
  productVariant.updateManyAndReturn.mockResolvedValue([]);
  await expect(
    service.adjustStock({ variantId: 'v1', delta: -9 }),
  ).rejects.toThrow('insufficient stock');
  expect(productVariant.updateManyAndReturn).toHaveBeenCalledWith({
    where: { id: 'v1', stockQty: { gte: 9 } },
    data: { stockQty: { increment: -9 } },
  });
});
