import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * JWT auth that never rejects: when a valid token is present the
 * request user is populated, otherwise it stays null (merge fix,
 * Phase 4). Used only by public endpoints that need to resolve the
 * admin panel's "me" restaurant id when the caller IS signed in
 * (GET /restaurants/me/reviews) — the public path is unchanged when
 * no token is sent.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override handleRequest(_err: any, user: any): any {
    return user ?? null;
  }
}
