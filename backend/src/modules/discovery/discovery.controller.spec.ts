import { DiscoveryAdminController } from './discovery-admin.controller';
import { DiscoveryController } from './discovery.controller';
import type { DiscoveryService } from './discovery.service';

/** Controllers are thin — these specs prove each route delegates to the service. */
describe('DiscoveryController', () => {
  const service = {
    listRestaurants: jest.fn(),
    getRestaurantDetail: jest.fn(),
    getRestaurantMenu: jest.fn(),
  };
  const controller = new DiscoveryController(service as unknown as DiscoveryService);

  it('GET /restaurants delegates the query to the service', async () => {
    service.listRestaurants.mockResolvedValue({ items: [], meta: {} });
    await controller.list({ q: 'moets' });
    expect(service.listRestaurants).toHaveBeenCalledWith({ q: 'moets' });
  });

  it('GET /restaurants/:id delegates to getRestaurantDetail', async () => {
    service.getRestaurantDetail.mockResolvedValue({ id: 'r-moets' });
    await controller.detail('r-moets');
    expect(service.getRestaurantDetail).toHaveBeenCalledWith('r-moets');
  });

  it('GET /restaurants/:id/menu delegates to getRestaurantMenu', async () => {
    service.getRestaurantMenu.mockResolvedValue([]);
    await controller.menu('r-moets');
    expect(service.getRestaurantMenu).toHaveBeenCalledWith('r-moets');
  });
});

describe('DiscoveryAdminController', () => {
  const service = {
    listRestaurantsForAdmin: jest.fn(),
    approveRestaurant: jest.fn(),
    rejectRestaurant: jest.fn(),
    listMenusForAdmin: jest.fn(),
    approveMenu: jest.fn(),
    rejectMenu: jest.fn(),
  };
  const controller = new DiscoveryAdminController(service as unknown as DiscoveryService);

  it('GET /admin/restaurants passes the status filter through', async () => {
    service.listRestaurantsForAdmin.mockResolvedValue([]);
    await controller.listRestaurants('pending');
    expect(service.listRestaurantsForAdmin).toHaveBeenCalledWith('pending');
  });

  it('POST /admin/restaurants/:id/approve delegates', async () => {
    service.approveRestaurant.mockResolvedValue({ status: 'approved' });
    await controller.approveRestaurant('r-1');
    expect(service.approveRestaurant).toHaveBeenCalledWith('r-1');
  });

  it('POST /admin/restaurants/:id/reject passes the reason through', async () => {
    service.rejectRestaurant.mockResolvedValue({ status: 'rejected' });
    await controller.rejectRestaurant('r-1', { reason: 'Missing FSSAI licence' });
    expect(service.rejectRestaurant).toHaveBeenCalledWith('r-1', 'Missing FSSAI licence');
  });

  it('GET /admin/menus passes the status filter through', async () => {
    service.listMenusForAdmin.mockResolvedValue([]);
    await controller.listMenus('pending');
    expect(service.listMenusForAdmin).toHaveBeenCalledWith('pending');
  });

  it('POST /admin/menus/:id/approve and /reject delegate with the reason', async () => {
    service.approveMenu.mockResolvedValue({ status: 'approved' });
    await controller.approveMenu('m-1');
    expect(service.approveMenu).toHaveBeenCalledWith('m-1');
    service.rejectMenu.mockResolvedValue({ status: 'rejected' });
    await controller.rejectMenu('m-1', { reason: 'Wrong price' });
    expect(service.rejectMenu).toHaveBeenCalledWith('m-1', 'Wrong price');
  });
});
