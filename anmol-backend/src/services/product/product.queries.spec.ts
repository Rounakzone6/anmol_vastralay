import { ProductQueries } from './product.queries';

const mockGet = jest.fn();
const mockSet = jest.fn();
jest.mock('@backend/config/redis.config', () => ({
  redis: {
    get: (...args: unknown[]) => mockGet(...args),
    set: (...args: unknown[]) => mockSet(...args),
  },
}));

const item = {
  id: 'p',
  name: 'Blue shirt',
  variants: [{ id: 'v', stockQty: 0 }],
  images: [],
  netPrice: 100,
};

function setup() {
  const product = {
    findMany: jest.fn().mockResolvedValue([item]),
    findFirst: jest.fn().mockResolvedValue(item),
    count: jest.fn().mockResolvedValue(1),
  };
  const prisma = { product, $primary: jest.fn(() => ({ product })) };
  const filter = { mightMatchQuery: () => false };
  return {
    queries: new ProductQueries(prisma as never, filter as never),
    prisma,
  };
}

beforeEach(() => jest.clearAllMocks());

it('reads current staff inventory from the primary without a cached snapshot', async () => {
  const { queries, prisma } = setup();
  const list = await queries.list({ page: 1, pageSize: 40 }, true);
  const detail = await queries.getById('p', true);
  expect(list.items[0].variants[0].stockQty).toBe(0);
  expect(detail.variants[0].stockQty).toBe(0);
  expect(prisma.$primary).toHaveBeenCalledTimes(2);
  expect(mockGet).not.toHaveBeenCalled();
  expect(mockSet).not.toHaveBeenCalled();
});

it('allows SKU searches even if the prefix index has no match', async () => {
  const { queries, prisma } = setup();
  const result = await queries.list({
    search: 'SKU123',
    page: 1,
    pageSize: 10,
  });
  expect(result.total).toBe(1);
  expect(prisma.product.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ isActive: true }),
    }),
  );
  expect(mockSet).toHaveBeenCalledTimes(1);
});
