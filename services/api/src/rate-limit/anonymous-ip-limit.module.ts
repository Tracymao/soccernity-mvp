import { Module } from '@nestjs/common';
import { RedisModule } from '../redis/redis.module';
import { AnonymousIpLimitGuard } from './anonymous-ip-limit';

// For any module whose controller names AnonymousIpLimitGuard in @UseGuards. Nest builds a guard named that way inside the
// module that holds the controller, so that module needs the guard's own dependency (RedisService) as well: this module
// re-exports RedisModule for that.
@Module({
  imports: [RedisModule],
  providers: [AnonymousIpLimitGuard],
  exports: [AnonymousIpLimitGuard, RedisModule],
})
export class AnonymousIpLimitModule {}
