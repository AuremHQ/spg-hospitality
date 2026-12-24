import { NotFoundException } from '@nestjs/common';
import { DiscoveryService } from './discovery.service';

function mockRepo() {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
    delete: jest.fn(),
  };
}

describe('DiscoveryService admin manage (add restaurant/menu)', () => {
  it('creates a restaurant live (approved) with its QR', async () => {
    const restaurants = mockRepo();
    const service = new DiscoveryService(
      restaurants as never,
      mockRepo() as never,
      mockRepo() as never,
      mockRepo() as never,
      mockRepo() as never,
      mockRepo() as never,
    );
    const saved = await service.createRestaurantForAdmin({
      name: 'Test Dhaba',
      address: 'Karol Bagh, Delhi',
      qrImageUrl: 'https://example.com/qr.png',
    });
    expect(saved.status).toBe('approved');
    expect(saved.qrImageUrl).toBe('https://example.com/qr.png');
  });

  it('adds a priced menu item live, and 404s for a missing restaurant', async () => {
    const restaurants = mockRepo();
    const menus = mockRepo();
    restaurants.findOne.mockResolvedValue({ id: 'r-1' });
    const service = new DiscoveryService(
      restaurants as never,
      mockRepo() as never,
      menus as never,
      mockRepo() as never,
      mockRepo() as never,
      mockRepo() as never,
    );
    const item = await service.createMenuItemForAdmin('r-1', {
      name: 'Butter Chicken',
      price: 450,
      veg: false,
    });
    expect(item.status).toBe('approved');
    expect(item.price).toBe(450);
    expect(item.type).toBe('a_la_carte');

    restaurants.findOne.mockResolvedValue(null);
    await expect(
      service.createMenuItemForAdmin('nope', { name: 'X', price: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
