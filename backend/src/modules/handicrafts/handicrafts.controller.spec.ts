import type { JwtPayload } from '../auth/jwt.strategy';
import { HandicraftsController } from './handicrafts.controller';
import type { HandicraftsService } from './handicrafts.service';

describe('HandicraftsController', () => {
  let service: jest.Mocked<HandicraftsService>;
  let controller: HandicraftsController;
  const customer = { sub: 'u-cust', role: 'customer' } as JwtPayload;
  const superAdmin = { sub: 'u-super', role: 'super_admin' } as JwtPayload;

  beforeEach(() => {
    service = {
      listPublicStores: jest.fn(),
      listAdminStores: jest.fn(),
      getStore: jest.fn(),
      createStore: jest.fn(),
      updateStore: jest.fn(),
      approveStore: jest.fn(),
      rejectStore: jest.fn(),
      listItems: jest.fn(),
      createItem: jest.fn(),
      updateItem: jest.fn(),
      deleteItem: jest.fn(),
      listDiscounts: jest.fn(),
      createDiscount: jest.fn(),
      applyDiscount: jest.fn(),
    } as unknown as jest.Mocked<HandicraftsService>;
    controller = new HandicraftsController(service);
  });

  it('delegates every endpoint with ids/dto + caller', async () => {
    await controller.listPublicStores({});
    expect(service.listPublicStores).toHaveBeenCalledWith({});
    await controller.listAdminStores(superAdmin);
    expect(service.listAdminStores).toHaveBeenCalledWith(superAdmin);
    await controller.getStore('s-1', customer);
    expect(service.getStore).toHaveBeenCalledWith('s-1', customer);
    await controller.createStore({ name: 'N', address: 'A' }, customer);
    expect(service.createStore).toHaveBeenCalledWith({ name: 'N', address: 'A' }, customer);
    await controller.updateStore('s-1', { name: 'R' }, customer);
    expect(service.updateStore).toHaveBeenCalledWith('s-1', { name: 'R' }, customer);
    await controller.approveStore('s-1', superAdmin);
    expect(service.approveStore).toHaveBeenCalledWith('s-1', superAdmin);
    await controller.rejectStore('s-1', superAdmin);
    expect(service.rejectStore).toHaveBeenCalledWith('s-1', superAdmin);
    await controller.listItems('s-1', {}, customer);
    expect(service.listItems).toHaveBeenCalledWith('s-1', {}, customer);
    await controller.createItem('s-1', { name: 'X', price: 50 }, customer);
    expect(service.createItem).toHaveBeenCalledWith('s-1', { name: 'X', price: 50 }, customer);
    await controller.updateItem('i-1', { price: 60 }, customer);
    expect(service.updateItem).toHaveBeenCalledWith('i-1', { price: 60 }, customer);
    await controller.deleteItem('i-1', customer);
    expect(service.deleteItem).toHaveBeenCalledWith('i-1', customer);
    await controller.listDiscounts('s-1', {}, customer);
    expect(service.listDiscounts).toHaveBeenCalledWith('s-1', {}, customer);
    await controller.createDiscount('s-1', { type: 'flat_pct', value: 10, validFrom: '2026-12-05', validTo: '2026-12-31' }, customer);
    expect(service.createDiscount).toHaveBeenCalled();
    await controller.applyDiscount('d-1', { price: 1000 });
    expect(service.applyDiscount).toHaveBeenCalledWith('d-1', { price: 1000 });
  });
});
