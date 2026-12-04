import type { JwtPayload } from '../auth/jwt.strategy';
import type { CreateReviewDto } from './dto/create-review.dto';
import type { ReplyReviewDto } from './dto/reply-review.dto';
import { ReviewsController } from './reviews.controller';
import type { ReviewsService } from './reviews.service';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('ReviewsController', () => {
  let service: jest.Mocked<ReviewsService>;
  let controller: ReviewsController;

  beforeEach(() => {
    service = {
      create: jest.fn(),
      list: jest.fn(),
      reply: jest.fn(),
    } as unknown as jest.Mocked<ReviewsService>;
    controller = new ReviewsController(service);
  });

  it('create delegates to the service with restaurant + dto + caller', async () => {
    const dto = { rating: 5 } as CreateReviewDto;
    const caller = user('u-1', 'customer');
    await controller.create('r-1', dto, caller);
    expect(service.create).toHaveBeenCalledWith('r-1', dto, caller);
  });

  it('list defaults to page 1, limit 20', async () => {
    await controller.list('r-1');
    expect(service.list).toHaveBeenCalledWith('r-1', 1, 20, null);
  });

  it('list passes page + limit through', async () => {
    await controller.list('r-1', '2', '10');
    expect(service.list).toHaveBeenCalledWith('r-1', 2, 10, null);
  });

  it('list passes a signed-in caller through (merge fix: "me" resolution)', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.list('me', undefined, undefined, caller);
    expect(service.list).toHaveBeenCalledWith('me', 1, 20, caller);
  });

  it('list rejects a non-integer page', async () => {
    await expect(controller.list('r-1', 'abc')).rejects.toThrow('page must be a positive integer');
  });

  it('list rejects a limit over 100', async () => {
    await expect(controller.list('r-1', '1', '101')).rejects.toThrow(
      'limit must be an integer between 1 and 100',
    );
  });

  it('reply delegates to the service with restaurant + review + dto + caller', async () => {
    const dto = { reply: 'Thank you!' } as ReplyReviewDto;
    const caller = user('u-admin', 'restaurant_admin');
    await controller.reply('r-1', 'rev-1', dto, caller);
    expect(service.reply).toHaveBeenCalledWith('r-1', 'rev-1', dto, caller);
  });
});
