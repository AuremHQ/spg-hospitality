import type { JwtPayload } from '../auth/jwt.strategy';
import type { CommissionsService } from './commissions.service';
import { RemittancesController } from './remittances.controller';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('RemittancesController', () => {
  let service: jest.Mocked<
    Pick<
      CommissionsService,
      'submitRemittance' | 'listRemittances' | 'listOverdue' | 'approveRemittance'
    >
  >;
  let controller: RemittancesController;

  beforeEach(() => {
    service = {
      submitRemittance: jest.fn(),
      listRemittances: jest.fn(),
      listOverdue: jest.fn(),
      approveRemittance: jest.fn(),
    } as unknown as jest.Mocked<
      Pick<
        CommissionsService,
        'submitRemittance' | 'listRemittances' | 'listOverdue' | 'approveRemittance'
      >
    >;
    controller = new RemittancesController(service as never);
  });

  it('submit delegates with dto + caller', async () => {
    const dto = { commissionId: 'c-1', amount: 100, bankRef: 'UTR123456789' };
    await controller.submit(dto, user('u-driver', 'driver'));
    expect(service.submitRemittance).toHaveBeenCalledWith(dto, user('u-driver', 'driver'));
  });

  it('list delegates with the caller', async () => {
    await controller.list(user('u-super', 'super_admin'));
    expect(service.listRemittances).toHaveBeenCalledWith(user('u-super', 'super_admin'));
  });

  it('overdue delegates', async () => {
    await controller.overdue();
    expect(service.listOverdue).toHaveBeenCalled();
  });

  it('approve delegates with the id', async () => {
    await controller.approve('r-1');
    expect(service.approveRemittance).toHaveBeenCalledWith('r-1');
  });
});
