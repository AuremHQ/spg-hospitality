import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { maskPhone } from '../../common/utils/phone.util';
import { parsePagination } from '../../common/utils/pagination.util';
import { Driver } from '../../database/entities/driver.entity';
import { Guide } from '../../database/entities/guide.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type {
  CreateDriverDto,
  CreateGuideDto,
  RejectDriverDto,
  UpdateDriverDto,
  UpdateGuideDto,
  VerifyDriverDto,
} from './dto/driver.dto';

/**
 * Driver/guide profiles — blueprint §7, §11.
 *
 * - A driver/guide creates their own profile; super admin verifies it
 *   (govt ID + licence + vehicle papers recorded) before they can take
 *   trips, and suspends/reinstates it.
 * - Phones are masked in every customer-facing view; contact goes
 *   through the pooled numbers, never the direct number.
 * - Verification documents are recorded as storage URLs only — the
 *   files themselves are not stored in the database.
 */

export interface ProfileList {
  items: (Driver | Guide)[];
  meta: { total: number; page: number; limit: number };
}

const SUPER_ADMIN_ONLY_DRIVER_FIELDS = ['idVerified', 'backgroundCheck', 'status'] as const;
const SUPER_ADMIN_ONLY_GUIDE_FIELDS = ['idVerified', 'backgroundCheck', 'status'] as const;

@Injectable()
export class DriversService {
  constructor(
    @InjectRepository(Driver)
    private readonly drivers: Repository<Driver>,
    @InjectRepository(Guide)
    private readonly guides: Repository<Guide>,
  ) {}

  // ---- Drivers ----

  /** A driver creates their own profile (one per user). */
  async createDriver(dto: CreateDriverDto, user: JwtPayload): Promise<Driver> {
    const existing = await this.drivers.findOne({ where: { userId: user.sub } });
    if (existing) throw new ConflictException('You already have a driver profile');
    const driver = this.drivers.create({ ...dto, userId: user.sub });
    return this.drivers.save(driver);
  }

  /**
   * Customer-facing driver list: verified + active only, phone masked,
   * paginated `{items, meta}`. Super admin with `scope=all` gets the
   * bare array of every profile (admin wire rule).
   */
  async listDrivers(
    query: Record<string, unknown>,
    user?: JwtPayload | null,
  ): Promise<ProfileList | Driver[]> {
    if (query.scope === 'all') {
      if (user?.role !== 'super_admin') {
        throw new ForbiddenException('Only super admin can list all driver profiles');
      }
      return this.drivers.find({ order: { createdAt: 'DESC' } });
    }
    const { page, limit } = parsePagination(query);
    const [items, total] = await this.drivers.findAndCount({
      where: { idVerified: true, status: 'active' },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items: items.map((d) => this.maskDriver(d)), meta: { total, page, limit } };
  }

  /** One driver profile — masked unless the caller is the owner or super admin. */
  async getDriver(id: string, user?: JwtPayload | null): Promise<Driver> {
    const driver = await this.drivers.findOne({ where: { id } });
    if (!driver) throw new NotFoundException(`Driver ${id} not found`);
    if (user?.role === 'super_admin' || user?.sub === driver.userId) return driver;
    return this.maskDriver(driver);
  }

  /** Owner edits their own contact/vehicle/documents; super admin may also change verification fields. */
  async updateDriver(id: string, dto: UpdateDriverDto, user: JwtPayload): Promise<Driver> {
    const driver = await this.drivers.findOne({ where: { id } });
    if (!driver) throw new NotFoundException(`Driver ${id} not found`);
    if (user.role !== 'super_admin' && user.sub !== driver.userId) {
      throw new ForbiddenException('You can only edit your own driver profile');
    }
    if (user.role !== 'super_admin') {
      for (const field of SUPER_ADMIN_ONLY_DRIVER_FIELDS) {
        if (dto[field] !== undefined) {
          throw new ForbiddenException(`Only super admin can change ${field}`);
        }
      }
    }
    Object.assign(driver, dto);
    return this.drivers.save(driver);
  }

  /** Super admin verifies the profile (govt ID / licence / vehicle papers checked). */
  async verifyDriver(id: string, dto: VerifyDriverDto): Promise<Driver> {
    const driver = await this.drivers.findOne({ where: { id } });
    if (!driver) throw new NotFoundException(`Driver ${id} not found`);
    driver.idVerified = true;
    if (dto.backgroundCheck !== undefined) driver.backgroundCheck = dto.backgroundCheck;
    return this.drivers.save(driver);
  }

  /** Super admin suspends the profile — it can take no new trips. */
  async suspendDriver(id: string): Promise<Driver> {
    const driver = await this.drivers.findOne({ where: { id } });
    if (!driver) throw new NotFoundException(`Driver ${id} not found`);
    driver.status = 'suspended';
    return this.drivers.save(driver);
  }

  /** Super admin reinstates a suspended profile. */
  async reinstateDriver(id: string): Promise<Driver> {
    const driver = await this.drivers.findOne({ where: { id } });
    if (!driver) throw new NotFoundException(`Driver ${id} not found`);
    driver.status = 'active';
    return this.drivers.save(driver);
  }

  /**
   * Super admin rejects the profile — it can take no new trips and the
   * reason is stored as the verification note (shown in the admin
   * verification queue; never shown to customers). A rejected profile
   * can be re-verified later; rejection does not delete anything.
   */
  async rejectDriver(id: string, dto: RejectDriverDto): Promise<Driver> {
    const driver = await this.drivers.findOne({ where: { id } });
    if (!driver) throw new NotFoundException(`Driver ${id} not found`);
    driver.status = 'suspended';
    driver.idVerified = false;
    driver.verificationNote = dto.reason;
    return this.drivers.save(driver);
  }

  // ---- Guides ----

  /** A guide creates their own profile (one per user). */
  async createGuide(dto: CreateGuideDto, user: JwtPayload): Promise<Guide> {
    const existing = await this.guides.findOne({ where: { userId: user.sub } });
    if (existing) throw new ConflictException('You already have a guide profile');
    // Guide languages/areas/themes are plain string lists; the jsonb
    // column stores them as-is (same pattern as review photos).
    const guide = this.guides.create({
      ...dto,
      languages: (dto.languages ?? []) as unknown as Guide['languages'],
      areas: (dto.areas ?? []) as unknown as Guide['areas'],
      themes: (dto.themes ?? []) as unknown as Guide['themes'],
      userId: user.sub,
    });
    return this.guides.save(guide);
  }

  /** Customer-facing guide list — same shape and masking as drivers. */
  async listGuides(
    query: Record<string, unknown>,
    user?: JwtPayload | null,
  ): Promise<ProfileList | Guide[]> {
    if (query.scope === 'all') {
      if (user?.role !== 'super_admin') {
        throw new ForbiddenException('Only super admin can list all guide profiles');
      }
      return this.guides.find({ order: { createdAt: 'DESC' } });
    }
    const { page, limit } = parsePagination(query);
    const [items, total] = await this.guides.findAndCount({
      where: { idVerified: true, status: 'active' },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items: items.map((g) => this.maskGuide(g)), meta: { total, page, limit } };
  }

  /** One guide profile — masked unless the caller is the owner or super admin. */
  async getGuide(id: string, user?: JwtPayload | null): Promise<Guide> {
    const guide = await this.guides.findOne({ where: { id } });
    if (!guide) throw new NotFoundException(`Guide ${id} not found`);
    if (user?.role === 'super_admin' || user?.sub === guide.userId) return guide;
    return this.maskGuide(guide);
  }

  async updateGuide(id: string, dto: UpdateGuideDto, user: JwtPayload): Promise<Guide> {
    const guide = await this.guides.findOne({ where: { id } });
    if (!guide) throw new NotFoundException(`Guide ${id} not found`);
    if (user.role !== 'super_admin' && user.sub !== guide.userId) {
      throw new ForbiddenException('You can only edit your own guide profile');
    }
    if (user.role !== 'super_admin') {
      for (const field of SUPER_ADMIN_ONLY_GUIDE_FIELDS) {
        if (dto[field] !== undefined) {
          throw new ForbiddenException(`Only super admin can change ${field}`);
        }
      }
    }
    Object.assign(guide, dto);
    return this.guides.save(guide);
  }

  /** Super admin verifies the guide profile (govt ID checked). */
  async verifyGuide(id: string, dto: VerifyDriverDto): Promise<Guide> {
    const guide = await this.guides.findOne({ where: { id } });
    if (!guide) throw new NotFoundException(`Guide ${id} not found`);
    guide.idVerified = true;
    if (dto.backgroundCheck !== undefined) guide.backgroundCheck = dto.backgroundCheck;
    return this.guides.save(guide);
  }

  /** Super admin suspends the guide profile — it can take no new trips. */
  async suspendGuide(id: string): Promise<Guide> {
    const guide = await this.guides.findOne({ where: { id } });
    if (!guide) throw new NotFoundException(`Guide ${id} not found`);
    guide.status = 'suspended';
    return this.guides.save(guide);
  }

  /** Super admin reinstates a suspended guide profile. */
  async reinstateGuide(id: string): Promise<Guide> {
    const guide = await this.guides.findOne({ where: { id } });
    if (!guide) throw new NotFoundException(`Guide ${id} not found`);
    guide.status = 'active';
    return this.guides.save(guide);
  }

  /** Super admin rejects the guide profile — same semantics as rejectDriver. */
  async rejectGuide(id: string, dto: RejectDriverDto): Promise<Guide> {
    const guide = await this.guides.findOne({ where: { id } });
    if (!guide) throw new NotFoundException(`Guide ${id} not found`);
    guide.status = 'suspended';
    guide.idVerified = false;
    guide.verificationNote = dto.reason;
    return this.guides.save(guide);
  }

  // ---- Masking (customer-facing views never show the direct number) ----

  /** Public driver view: masked phone, no licence number or document URLs. */
  maskDriver(driver: Driver): Driver {
    return {
      ...driver,
      phone: driver.phone ? maskPhone(driver.phone) : undefined,
      licenceNumber: undefined,
      govtIdUrl: undefined,
      licenceDocUrl: undefined,
      vehiclePapersUrl: undefined,
      verificationNote: undefined,
    };
  }

  /** Public guide view: masked phone, no document URL. */
  maskGuide(guide: Guide): Guide {
    return {
      ...guide,
      phone: guide.phone ? maskPhone(guide.phone) : undefined,
      govtIdUrl: undefined,
      verificationNote: undefined,
    };
  }
}
