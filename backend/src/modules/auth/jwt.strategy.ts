import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { TokenStore } from './token-store';
import { TOKEN_STORE } from './tokens';

export interface JwtPayload {
  sub: string;
  phone?: string;
  email?: string;
  role: string;
  deviceId?: string;
  jti?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @Inject(TOKEN_STORE) private readonly tokens: TokenStore,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('app.jwtSecret'),
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    // Logged-out tokens are on the Redis blocklist.
    if (payload.jti && (await this.tokens.isAccessBlocked(payload.jti))) {
      throw new UnauthorizedException('Token has been revoked. Please sign in again.');
    }
    return payload;
  }
}
