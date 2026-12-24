import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type FindOptionsWhere, Repository } from 'typeorm';
import { User } from '../../database/entities/user.entity';
import { Driver } from '../../database/entities/driver.entity';
import { Guide } from '../../database/entities/guide.entity';
import { maskPhone } from '../../common/utils/phone.util';
import { DriversService } from '../drivers/drivers.service';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { UpdateProfileDto } from './dto/update-profile.dto';

/** Partner roles — the only roles that wait in the approval queue. */
const PARTNER_ROLES = ['driver', 'guide', 'company'];

/**
 * One partner as the admin queue sees it. Phone is shown in full —
 * the admin calls this number to verify identity. PIN hashes,
 * password hashes and TOTP secrets are never returned.
 */
export interface PartnerSummary {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: string;
  status: string;
  languages: string[];
  area: string | null;
  vehicleReg: string | null;
  vehicleCategory: string | null;
  companyName: string | null;
  managerName: string | null;
  contactPhone: string | null;
  country: string | null;
  createdAt: Date;
}

export interface PublicProfile {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: string;
  status: string;
  optInWhatsapp: boolean;
  optInSms: boolean;
  optInPush: boolean;
  optInEmail: boolean;
  optInMarketing: boolean;
  createdAt: Date;
  /** Guide: languages spoken. */
  languages: string[];
  /** Guide: operating area. */
  area: string | null;
  /** Driver: vehicle registration number. */
  vehicleReg: string | null;
  /** Driver: vehicle category. */
  vehicleCategory: string | null;
  /** Company: registered company name. */
  companyName: string | null;
  /** Company: manager / primary contact name. */
  managerName: string | null;
  /** Company: contact phone. */
  contactPhone: string | null;
  /** Company: country of origin. */
  country: string | null;
  /** Linked driver profile id, when the user has one. */
  driverId: string | null;
  /** Linked guide profile id, when the user has one. */
  guideId: string | null;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Driver) private readonly drivers: Repository<Driver>,
    @InjectRepository(Guide) private readonly guides: Repository<Guide>,
    private readonly driversService: DriversService,
  ) {}

  // ---- Partner approval queue (Item 4, Dec 5 2026) ----
  // Mirrors the restaurant approve/reject pattern in DiscoveryService.

  async listPartnersForAdmin(status?: string): Promise<PartnerSummary[]> {
    const where: FindOptionsWhere<User> = { role: In(PARTNER_ROLES) };
    if (status) where.status = status;
    const partners = await this.users.find({ where, order: { createdAt: 'ASC' } });
    return partners.map((partner) => this.toPartnerSummary(partner));
  }

  /** Every user (guests included) for the admin Users screen. Safe fields only. */
  async listAllUsersForAdmin(role?: string, status?: string): Promise<PartnerSummary[]> {
    const where: FindOptionsWhere<User> = {};
    if (role) where.role = role;
    if (status) where.status = status;
    const users = await this.users.find({ where, order: { createdAt: 'DESC' } });
    return users.map((user) => this.toPartnerSummary(user));
  }

  async approvePartner(id: string): Promise<PartnerSummary> {
    const partner = await this.findPartner(id);
    partner.status = 'active';
    const saved = await this.users.save(partner);
    this.logger.log(`Partner ${id} (${partner.role}) approved by admin`);
    // Create the driver/guide profile row from the details stored at
    // registration, so the partner can be listed and booked once the
    // profile itself is verified. Best effort: approval stands even
    // if the row already exists or the create fails.
    await this.createProfileRow(partner);
    return this.toPartnerSummary(saved);
  }

  async rejectPartner(id: string, reason: string): Promise<PartnerSummary> {
    const partner = await this.findPartner(id);
    this.logger.log(`Partner ${id} (${partner.role}) rejected: ${reason}`);
    partner.status = 'blocked';
    const saved = await this.users.save(partner);
    return this.toPartnerSummary(saved);
  }

  private async findPartner(id: string): Promise<User> {
    const partner = await this.users.findOne({ where: { id } });
    if (!partner) throw new NotFoundException(`User ${id} not found`);
    if (!PARTNER_ROLES.includes(partner.role)) {
      throw new BadRequestException('Only driver, guide and company accounts need approval');
    }
    return partner;
  }

  private async createProfileRow(partner: User): Promise<void> {
    const asUser: JwtPayload = {
      sub: partner.id,
      role: partner.role,
      deviceId: 'admin-approval',
    };
    try {
      if (partner.role === 'driver') {
        await this.driversService.createDriver(
          {
            name: partner.name ?? 'Driver',
            phone: partner.phone ?? undefined,
            vehicleMake: partner.vehicleCategory ?? undefined,
            vehicleNumber: partner.vehicleReg ?? undefined,
          },
          asUser,
        );
      } else if (partner.role === 'guide') {
        await this.driversService.createGuide(
          {
            name: partner.name ?? 'Guide',
            phone: partner.phone ?? undefined,
            languages: partner.languages ?? [],
            areas: partner.area ? [partner.area] : [],
          },
          asUser,
        );
      }
      // Companies have no driver/guide profile row — they book for guests.
    } catch (error) {
      if (error instanceof ConflictException) {
        this.logger.log(`Partner ${partner.id} already has a profile row`);
        return;
      }
      this.logger.warn(`Could not create profile row for partner ${partner.id}: ${error}`);
    }
  }

  private toPartnerSummary(user: User): PartnerSummary {
    return {
      id: user.id,
      name: user.name ?? null,
      phone: user.phone ?? null,
      email: user.email ?? null,
      role: user.role,
      status: user.status,
      languages: user.languages ?? [],
      area: user.area ?? null,
      vehicleReg: user.vehicleReg ?? null,
      vehicleCategory: user.vehicleCategory ?? null,
      companyName: user.companyName ?? null,
      managerName: user.managerName ?? null,
      contactPhone: user.contactPhone ?? null,
      country: user.country ?? null,
      createdAt: user.createdAt,
    };
  }

  async profile(userId: string): Promise<PublicProfile> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return this.toPublicProfile(user);
  }

  /**
   * PATCH /users/me — the signed-in user updates their own profile
   * (blueprint §4, §11). Only the whitelisted fields in
   * [UpdateProfileDto] are applied; role may only move between the
   * four self-service roles. The linked driver/guide ids are read
   * back so the app can build the profile QR link
   * (guides/<guideId>, drivers/<driverId>).
   */
  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<PublicProfile> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.name !== undefined) user.name = dto.name;
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.languages !== undefined) user.languages = dto.languages;
    if (dto.area !== undefined) user.area = dto.area;
    if (dto.vehicleReg !== undefined) user.vehicleReg = dto.vehicleReg;
    if (dto.vehicleCategory !== undefined)
      user.vehicleCategory = dto.vehicleCategory;
    if (dto.companyName !== undefined) user.companyName = dto.companyName;
    if (dto.managerName !== undefined) user.managerName = dto.managerName;
    if (dto.contactPhone !== undefined) user.contactPhone = dto.contactPhone;
    if (dto.country !== undefined) user.country = dto.country;
    const saved = await this.users.save(user);
    return this.toPublicProfile(saved);
  }

  private async toPublicProfile(user: User): Promise<PublicProfile> {
    const [driver, guide] = await Promise.all([
      this.drivers.findOne({ where: { userId: user.id } }),
      this.guides.findOne({ where: { userId: user.id } }),
    ]);
    return {
      id: user.id,
      name: user.name ?? null,
      phone: user.phone ? maskPhone(user.phone) : null,
      email: user.email ?? null,
      role: user.role,
      status: user.status,
      optInWhatsapp: user.optInWhatsapp,
      optInSms: user.optInSms,
      optInPush: user.optInPush,
      optInEmail: user.optInEmail,
      optInMarketing: user.optInMarketing,
      createdAt: user.createdAt,
      languages: user.languages ?? [],
      area: user.area ?? null,
      vehicleReg: user.vehicleReg ?? null,
      vehicleCategory: user.vehicleCategory ?? null,
      companyName: user.companyName ?? null,
      managerName: user.managerName ?? null,
      contactPhone: user.contactPhone ?? null,
      country: user.country ?? null,
      driverId: driver?.id ?? null,
      guideId: guide?.id ?? null,
    };
  }
}
