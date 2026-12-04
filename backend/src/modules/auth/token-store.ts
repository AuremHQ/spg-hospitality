import { Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { sha256 } from '../../common/utils/totp.util';

/** Refresh-token + access-token blocklist storage (Redis in prod). */
export interface TokenStore {
  storeRefresh(userId: string, deviceId: string, tokenHash: string, ttlMs: number): Promise<void>;
  getRefresh(userId: string, deviceId: string): Promise<string | null>;
  deleteRefresh(userId: string, deviceId: string): Promise<void>;
  blockAccess(jti: string, ttlMs: number): Promise<void>;
  isAccessBlocked(jti: string): Promise<boolean>;
}

export class MemoryTokenStore implements TokenStore {
  private readonly refresh = new Map<string, string>();
  private readonly blocked = new Set<string>();
  async storeRefresh(
    userId: string,
    deviceId: string,
    tokenHash: string,
    _ttlMs?: number,
  ): Promise<void> {
    this.refresh.set(`${userId}:${deviceId}`, tokenHash);
  }
  async getRefresh(userId: string, deviceId: string): Promise<string | null> {
    return this.refresh.get(`${userId}:${deviceId}`) ?? null;
  }
  async deleteRefresh(userId: string, deviceId: string): Promise<void> {
    this.refresh.delete(`${userId}:${deviceId}`);
  }
  async blockAccess(jti: string, _ttlMs?: number): Promise<void> {
    this.blocked.add(jti);
  }
  async isAccessBlocked(jti: string): Promise<boolean> {
    return this.blocked.has(jti);
  }
}

@Injectable()
export class RedisTokenStore implements TokenStore {
  constructor(private readonly redis: Redis) {}
  async storeRefresh(
    userId: string,
    deviceId: string,
    tokenHash: string,
    ttlMs: number,
  ): Promise<void> {
    await this.redis.set(`refresh:${userId}:${deviceId}`, tokenHash, 'PX', ttlMs);
  }
  async getRefresh(userId: string, deviceId: string): Promise<string | null> {
    return this.redis.get(`refresh:${userId}:${deviceId}`);
  }
  async deleteRefresh(userId: string, deviceId: string): Promise<void> {
    await this.redis.del(`refresh:${userId}:${deviceId}`);
  }
  async blockAccess(jti: string, ttlMs: number): Promise<void> {
    await this.redis.set(`blocklist:${jti}`, '1', 'PX', ttlMs);
  }
  async isAccessBlocked(jti: string): Promise<boolean> {
    return (await this.redis.exists(`blocklist:${jti}`)) === 1;
  }
}

export function hashToken(token: string): string {
  return sha256(token);
}
