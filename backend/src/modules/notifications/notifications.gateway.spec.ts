import { JwtService } from '@nestjs/jwt';
import { NotificationsGateway } from './notifications.gateway';

describe('NotificationsGateway (bell + beep socket)', () => {
  it('joins the per-user room on a valid token', async () => {
    const jwt = {
      verify: (): Record<string, unknown> => ({ sub: 'user-1', role: 'customer' }),
    } as unknown as JwtService;
    const gateway = new NotificationsGateway(jwt);
    const join = jest.fn();
    const disconnect = jest.fn();
    const client = {
      handshake: { auth: { token: 'valid' }, headers: {} },
      data: {},
      join,
      disconnect,
    } as unknown as Parameters<NotificationsGateway['handleConnection']>[0];
    await gateway.handleConnection(client);
    expect(join).toHaveBeenCalledWith('user:user-1');
    expect(disconnect).not.toHaveBeenCalled();
  });

  it('disconnects a socket with no token', async () => {
    const jwt = {
      verify: (): never => {
        throw new Error('bad token');
      },
    } as unknown as JwtService;
    const gateway = new NotificationsGateway(jwt);
    const disconnect = jest.fn();
    const client = {
      handshake: { auth: {}, headers: {} },
      data: {},
      join: jest.fn(),
      disconnect,
    } as unknown as Parameters<NotificationsGateway['handleConnection']>[0];
    await gateway.handleConnection(client);
    expect(disconnect).toHaveBeenCalledWith(true);
  });

  it('emits a notification to the user room', () => {
    const jwt = {} as unknown as JwtService;
    const gateway = new NotificationsGateway(jwt);
    const emit = jest.fn();
    gateway.server = {
      to: jest.fn().mockReturnValue({ emit }),
    } as unknown as typeof gateway.server;
    gateway.emitToUser('user-1', { id: 'n1', message: 'hello' });
    expect(gateway.server.to).toHaveBeenCalledWith('user:user-1');
    expect(emit).toHaveBeenCalledWith('notification', { id: 'n1', message: 'hello' });
  });
});
