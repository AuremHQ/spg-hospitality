import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '../auth/jwt.strategy';
import { calculateDiscountedPrice, HandicraftsService } from './handicrafts.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
  delete: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
    delete: jest.fn(() => Promise.resolve({ affected: 1 })),
  } as unknown as MockRepo;
}

function user(sub: string, role: string): { sub: string; role: string } {
  return { sub, role };
}

const NOW = new Date('2026-12-04T12:00:00Z');

describe('calculateDiscountedPrice', () => {
  it('flat_pct takes the percentage, rounded to paise', () => {
    expect(calculateDiscountedPrice('flat_pct', 10, 1000)).toEqual({
      discountAmount: 100,
      finalPrice: 900,
    });
    expect(calculateDiscountedPrice('flat_pct', 10, 333)).toEqual({
      discountAmount: 33.3,
      finalPrice: 299.7,
    });
  });

  it('flat_amt subtracts the amount but never below zero', () => {
    expect(calculateDiscountedPrice('flat_amt', 200, 1000)).toEqual({
      discountAmount: 200,
      finalPrice: 800,
    });
    expect(calculateDiscountedPrice('flat_amt', 2000, 1000)).toEqual({
      discountAmount: 1000,
      finalPrice: 0,
    });
  });

  it('rejects a pct over 100 and an unknown type', () => {
    expect(() => calculateDiscountedPrice('flat_pct', 101, 1000)).toThrow(BadRequestException);
    expect(() => calculateDiscountedPrice('bogus', 10, 1000)).toThrow(BadRequestException);
  });
});

describe('HandicraftsService', () => {
  let stores: MockRepo;
  let items: MockRepo;
  let discounts: MockRepo;
  let service: HandicraftsService;
  const superAdmin = user('u-super', 'super_admin') as JwtPayload;
  const owner = user('u-owner', 'customer') as JwtPayload;
  const stranger = user('u-stranger', 'customer') as JwtPayload;

  const store = {
    id: 's-1',
    name: 'Placeholder Crafts',
    address: 'Placeholder Street, Delhi',
    photos: [],
    ownerContact: '+911100000000',
    status: 'approved',
    adminUserId: 'u-owner',
  };

  beforeEach(() => {
    stores = mockRepo();
    items = mockRepo();
    discounts = mockRepo();
    stores.find.mockResolvedValue([{ ...store }]);
    stores.findOne.mockResolvedValue({ ...store });
    service = new HandicraftsService(stores as never, items as never, discounts as never);
  });

  describe('stores', () => {
    it('public list shows approved stores only and never the owner contact', async () => {
      stores.find.mockResolvedValue([{ ...store }, { ...store, id: 's-2', status: 'pending' }]);
      const out = await service.listPublicStores({});
      expect(out.items).toHaveLength(1);
      expect(out.items[0]).not.toHaveProperty('ownerContact');
      expect(out.meta).toEqual({ total: 1, page: 1, limit: 20 });
    });

    it('a pending store is hidden from the public but visible to its owner', async () => {
      stores.findOne.mockResolvedValue({ ...store, status: 'pending' });
      await expect(service.getStore('s-1')).rejects.toThrow(NotFoundException);
      await expect(service.getStore('s-1', owner)).resolves.toMatchObject({ id: 's-1' });
    });

    it('create starts pending; approve/reject are super-admin only', async () => {
      const created = await service.createStore(
        { name: 'New Store', address: 'Somewhere, Delhi' },
        owner,
      );
      expect(created.status).toBe('pending');
      expect(created.adminUserId).toBe('u-owner');
      await expect(service.approveStore('s-1', owner)).rejects.toThrow(ForbiddenException);
      expect(await service.approveStore('s-1', superAdmin)).toMatchObject({ status: 'approved' });
      expect(await service.rejectStore('s-1', superAdmin)).toMatchObject({ status: 'rejected' });
    });

    it('only the owner or super admin can update a store', async () => {
      await expect(service.updateStore('s-1', { name: 'Renamed' }, stranger)).rejects.toThrow(
        ForbiddenException,
      );
      expect(await service.updateStore('s-1', { name: 'Renamed' }, owner)).toMatchObject({
        name: 'Renamed',
      });
    });
  });

  describe('items', () => {
    it('public list hides unavailable items; owner with all=true sees them', async () => {
      items.find.mockResolvedValue([
        { id: 'i-1', storeId: 's-1', name: 'A', price: 100, stock: 5, available: true },
        { id: 'i-2', storeId: 's-1', name: 'B', price: 200, stock: 0, available: false },
      ]);
      expect((await service.listItems('s-1', {})).items.map((i) => i.id)).toEqual(['i-1']);
      expect((await service.listItems('s-1', { all: 'true' }, owner)).items).toHaveLength(2);
      expect((await service.listItems('s-1', { all: 'true' }, stranger)).items).toHaveLength(1);
    });

    it('getItem returns an available item from an approved store (merge fix)', async () => {
      items.findOne.mockResolvedValue({
        id: 'i-1',
        storeId: 's-1',
        name: 'A',
        price: 100,
        stock: 5,
        available: true,
      });
      expect(await service.getItem('i-1', stranger)).toMatchObject({ id: 'i-1', name: 'A' });
    });

    it('getItem 404s for a stranger on an unavailable item or a pending store (merge fix)', async () => {
      items.findOne.mockResolvedValue({
        id: 'i-2',
        storeId: 's-1',
        name: 'B',
        price: 200,
        stock: 0,
        available: false,
      });
      await expect(service.getItem('i-2', stranger)).rejects.toThrow(NotFoundException);
      await expect(service.getItem('i-2', owner)).resolves.toMatchObject({ id: 'i-2' });

      stores.findOne.mockResolvedValue({ ...store, status: 'pending' });
      items.findOne.mockResolvedValue({
        id: 'i-1',
        storeId: 's-1',
        name: 'A',
        price: 100,
        stock: 5,
        available: true,
      });
      await expect(service.getItem('i-1', stranger)).rejects.toThrow(NotFoundException);
      await expect(service.getItem('i-1', superAdmin)).resolves.toMatchObject({ id: 'i-1' });
    });

    it('create/update/delete are owner-or-super-admin only', async () => {
      await expect(service.createItem('s-1', { name: 'X', price: 50 }, stranger)).rejects.toThrow(
        ForbiddenException,
      );
      const created = await service.createItem('s-1', { name: 'X', price: 50 }, owner);
      expect(created).toMatchObject({ storeId: 's-1', name: 'X', stock: 0, available: true });
      items.findOne.mockResolvedValue({ id: 'i-1', storeId: 's-1', name: 'A', price: 100 });
      expect(await service.updateItem('i-1', { price: 150 }, owner)).toMatchObject({ price: 150 });
      expect(await service.deleteItem('i-1', superAdmin)).toEqual({ deleted: true });
      expect(items.delete).toHaveBeenCalledWith('i-1');
    });
  });

  describe('discounts', () => {
    const discount = {
      id: 'd-1',
      storeId: 's-1',
      type: 'flat_pct',
      value: '10',
      validFrom: new Date('2026-12-01T00:00:00Z'),
      validTo: new Date('2026-12-31T00:00:00Z'),
      redemptions: 2,
      status: 'active',
    };

    it('apply validates the window, increments redemptions, returns the math', async () => {
      discounts.findOne.mockResolvedValue({ ...discount });
      const out = await service.applyDiscount('d-1', { price: 1000 }, NOW);
      expect(out).toEqual({
        discountId: 'd-1',
        storeId: 's-1',
        type: 'flat_pct',
        value: '10',
        originalPrice: 1000,
        discountAmount: 100,
        finalPrice: 900,
        redemptions: 3,
      });
    });

    it('apply rejects an expired discount and an inactive one', async () => {
      discounts.findOne.mockResolvedValue({
        ...discount,
        validTo: new Date('2026-12-03T00:00:00Z'),
      });
      await expect(service.applyDiscount('d-1', { price: 1000 }, NOW)).rejects.toThrow(
        BadRequestException,
      );
      discounts.findOne.mockResolvedValue({ ...discount, status: 'inactive' });
      await expect(service.applyDiscount('d-1', { price: 1000 }, NOW)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('public discount list shows live ones only; create validates pct and window', async () => {
      discounts.find.mockResolvedValue([
        { ...discount },
        { ...discount, id: 'd-2', validTo: new Date('2026-12-03T00:00:00Z') },
      ]);
      expect((await service.listDiscounts('s-1', {}, undefined, NOW)).map((d) => d.id)).toEqual([
        'd-1',
      ]);
      await expect(
        service.createDiscount(
          's-1',
          { type: 'flat_pct', value: 150, validFrom: '2026-12-05', validTo: '2026-12-31' },
          owner,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createDiscount(
          's-1',
          { type: 'flat_amt', value: 100, validFrom: '2026-12-31', validTo: '2026-12-05' },
          owner,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
