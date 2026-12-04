import type { JwtPayload } from '../auth/jwt.strategy';
import { AnalyticsController } from './analytics.controller';
import type { AnalyticsService } from './analytics.service';

describe('AnalyticsController', () => {
  it('delegates overview with query + caller', async () => {
    const service = { getOverview: jest.fn() } as unknown as jest.Mocked<AnalyticsService>;
    const controller = new AnalyticsController(service);
    const admin = { sub: 'u-super', role: 'super_admin' } as JwtPayload;
    await controller.overview({ restaurantId: 'r-1' }, admin);
    expect(service.getOverview).toHaveBeenCalledWith({ restaurantId: 'r-1' }, admin);
  });
});
