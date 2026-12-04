import type { JwtPayload } from '../auth/jwt.strategy';
import type { RecordPaymentDto } from './dto/record-payment.dto';
import { PaymentsController } from './payments.controller';
import type { PaymentsService } from './payments.service';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('PaymentsController', () => {
  let service: jest.Mocked<PaymentsService>;
  let controller: PaymentsController;

  beforeEach(() => {
    service = {
      record: jest.fn(),
      listForBooking: jest.fn(),
      listAll: jest.fn(),
      getOne: jest.fn(),
      confirm: jest.fn(),
      dispute: jest.fn(),
    } as unknown as jest.Mocked<PaymentsService>;
    controller = new PaymentsController(service);
  });

  it('record / list delegate with booking id + dto + caller', async () => {
    const dto = { amount: 1200, utr: '123456789012' } as RecordPaymentDto;
    const caller = user('u-1', 'customer');
    await controller.record('b-1', dto, caller);
    expect(service.record).toHaveBeenCalledWith('b-1', dto, caller);
    await controller.listForBooking('b-1', caller);
    expect(service.listForBooking).toHaveBeenCalledWith('b-1', caller);
  });

  it('listAll delegates the admin queue with the restaurant filter', async () => {
    const superAdmin = user('u-super', 'super_admin');
    await controller.listAll('r-1', superAdmin);
    expect(service.listAll).toHaveBeenCalledWith({ restaurantId: 'r-1' }, superAdmin);
    await controller.listAll(undefined, superAdmin);
    expect(service.listAll).toHaveBeenCalledWith({ restaurantId: undefined }, superAdmin);
  });

  it('getOne / confirm / dispute delegate with id + caller', async () => {
    const admin = user('u-admin', 'restaurant_admin');
    await controller.getOne('p-1', admin);
    expect(service.getOne).toHaveBeenCalledWith('p-1', admin);
    await controller.confirm('p-1', admin);
    expect(service.confirm).toHaveBeenCalledWith('p-1', admin);
    await controller.dispute('p-1', admin);
    expect(service.dispute).toHaveBeenCalledWith('p-1', admin);
  });
});
