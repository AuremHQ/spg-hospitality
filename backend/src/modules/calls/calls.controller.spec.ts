import type { JwtPayload } from '../auth/jwt.strategy';
import { CallsController } from './calls.controller';
import type { CallsService } from './calls.service';
import type { AssignPooledNumberDto } from './dto/assign-pooled-number.dto';
import type { InitiateCallDto } from './dto/initiate-call.dto';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('CallsController', () => {
  let service: jest.Mocked<CallsService>;
  let controller: CallsController;

  beforeEach(() => {
    service = {
      setConsent: jest.fn(),
      assignPooledNumber: jest.fn(),
      assignPooledNumbers: jest.fn(),
      initiateCall: jest.fn(),
      listCalls: jest.fn(),
      getCall: jest.fn(),
    } as unknown as jest.Mocked<CallsService>;
    controller = new CallsController(service);
  });

  it('setConsent delegates with the caller id + dto', async () => {
    const caller = user('u-1', 'customer');
    await controller.setConsent({ consent: true }, caller);
    expect(service.setConsent).toHaveBeenCalledWith('u-1', { consent: true });
  });

  it('assignPooledNumbers delegates the admin bulk assign', async () => {
    const superAdmin = user('u-super', 'super_admin');
    const dto = { bookingNumber: '+911140000001', supportNumber: '+911140000002' };
    await controller.assignPooledNumbers('r-1', dto, superAdmin);
    expect(service.assignPooledNumbers).toHaveBeenCalledWith('r-1', dto, superAdmin);
  });

  it('assignPooledNumber / initiateCall delegate with restaurant + dto + caller', async () => {
    const superAdmin = user('u-super', 'super_admin');
    const dto = { number: '+911140000001', type: 'booking' } as AssignPooledNumberDto;
    await controller.assignPooledNumber('r-1', dto, superAdmin);
    expect(service.assignPooledNumber).toHaveBeenCalledWith('r-1', dto, superAdmin);

    const caller = user('u-1', 'customer');
    const callDto = { bookingId: 'b-1' } as InitiateCallDto;
    await controller.initiateCall('r-1', callDto, caller);
    expect(service.initiateCall).toHaveBeenCalledWith('r-1', callDto, caller);
  });

  it('listCalls / getCall delegate with id + caller', async () => {
    const admin = user('u-admin', 'restaurant_admin');
    await controller.listCalls('r-1', admin);
    expect(service.listCalls).toHaveBeenCalledWith('r-1', admin);
    await controller.getCall('c-1', admin);
    expect(service.getCall).toHaveBeenCalledWith('c-1', admin);
  });
});
