import { Controller, Get, Param, Post } from '@nestjs/common';
import { WalkinsService } from './walkins.service';
import type { WalkinStatus } from './walkins.service';

/**
 * Public walk-in endpoints (merge fix, Phase 4) — the customer app
 * tracks its own waitlist entry by the id returned at join. No auth:
 * the UUID is unguessable and the status payload carries no guest
 * name/phone. The admin queue (list + transitions) stays behind
 * JwtAuthGuard in WalkinsController.
 */
@Controller('walkins')
export class WalkinsPublicController {
  constructor(private readonly walkins: WalkinsService) {}

  /** Public status for one entry (position + wait, no PII). */
  @Get(':id/status')
  async status(@Param('id') id: string): Promise<WalkinStatus> {
    return this.walkins.status(id);
  }

  /** Public leave — a live party leaves the queue. */
  @Post(':id/leave')
  async leave(@Param('id') id: string): Promise<WalkinStatus> {
    return this.walkins.leavePublic(id);
  }
}
