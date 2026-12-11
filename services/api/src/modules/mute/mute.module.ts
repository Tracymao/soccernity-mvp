import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthFoundationModule } from '../auth/auth-foundation.module';
import { MuteController } from './mute.controller';
import { MuteService } from './mute.service';

// sprint-6/muted-accounts-list -- the Mute write side (see MuteService). The read side is the notification policy.
@Module({
  imports: [PrismaModule, AuthFoundationModule],
  controllers: [MuteController],
  providers: [MuteService],
})
export class MuteModule {}
