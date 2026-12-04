import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { JwtPayload } from '../auth/jwt.strategy';

/**
 * Real-time notifications (plan §3, bell + beep).
 * Per-user channel `user:{id}:notifications`, delivery < 1 s.
 * Client falls back to polling GET /notifications/unread-count every 30 s.
 */
@WebSocketGateway({ cors: { origin: true }, namespace: '/notifications' })
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token = this.extractToken(client);
      if (!token) throw new Error('No token');
      const payload = this.jwt.verify<JwtPayload>(token);
      client.data.userId = payload.sub;
      await client.join(`user:${payload.sub}`);
      this.logger.log(`socket connected user=${payload.sub}`);
    } catch {
      this.logger.warn('socket connection rejected: bad token');
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`socket disconnected user=${client.data?.userId ?? 'unknown'}`);
  }

  /** Client pings to keep the channel alive; server answers with unread count. */
  @SubscribeMessage('ping')
  handlePing(@ConnectedSocket() client: Socket, @MessageBody() _body: unknown): { event: string } {
    void client;
    return { event: 'pong' };
  }

  emitToUser(userId: string, payload: Record<string, unknown>): void {
    this.server?.to(`user:${userId}`).emit('notification', payload);
  }

  private extractToken(client: Socket): string | null {
    const auth = client.handshake.auth?.token as string | undefined;
    if (auth) return auth;
    const header = client.handshake.headers.authorization;
    if (header?.startsWith('Bearer ')) return header.slice(7);
    return null;
  }
}
