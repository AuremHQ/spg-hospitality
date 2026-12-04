import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../database/entities/user.entity';
import { maskPhone } from '../../common/utils/phone.util';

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
}

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async profile(userId: string): Promise<PublicProfile> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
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
    };
  }
}
