import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import {
  POINTS_CAP_GIVEN_KEY,
  POINTS_CAP_MAX,
  POINTS_CAP_MIN,
  POINTS_CAP_RECEIVED_KEY,
  PointsConfig,
} from '../points/points-config.service';
import { UpdatePointsCapsDto } from './dto/update-points-caps.dto';

export interface PointsCapsSettingView {
  /** What applies now, whole points per day. */
  given: number;
  received: number;
  /** What applies if nothing is saved (the environment value, then the built-in default). */
  defaultGiven: number;
  defaultReceived: number;
  min: number;
  max: number;
}

// CH-H53 (Decision Log #862): the admin-editable daily point caps (docs/contest-spec.md section 9b). Stored in
// PlatformSetting; read by PointsConfig, which caches for at most a minute. A save applies from the next award only
// and never rewrites a past one. The audit row records who changed it and the old and new values.
@Injectable()
export class AdminPlatformSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pointsConfig: PointsConfig,
    private readonly actionLog: AdminActionLogService,
  ) {}

  async getPointsCaps(): Promise<PointsCapsSettingView> {
    await this.pointsConfig.refresh();
    return this.view();
  }

  async updatePointsCaps(adminId: string, dto: UpdatePointsCapsDto): Promise<PointsCapsSettingView> {
    await this.pointsConfig.refresh();
    const before = this.pointsConfig.capsInPoints;

    // The two settings and the audit row are one transaction.
    await this.prisma.$transaction(async (tx) => {
      await tx.platformSetting.upsert({
        where: { key: POINTS_CAP_GIVEN_KEY },
        create: { key: POINTS_CAP_GIVEN_KEY, intValue: dto.given, updatedByAdminId: adminId },
        update: { intValue: dto.given, updatedByAdminId: adminId },
      });
      await tx.platformSetting.upsert({
        where: { key: POINTS_CAP_RECEIVED_KEY },
        create: { key: POINTS_CAP_RECEIVED_KEY, intValue: dto.received, updatedByAdminId: adminId },
        update: { intValue: dto.received, updatedByAdminId: adminId },
      });
      await this.actionLog.record(
        adminId,
        ADMIN_ACTION_LOG_ACTIONS.PLATFORM_POINTS_CAPS_UPDATED,
        ADMIN_ACTION_LOG_TARGET_TYPES.PLATFORM_SETTING,
        'points_daily_caps',
        `given ${before.given} -> ${dto.given}; received ${before.received} -> ${dto.received} (points per day)`,
        tx,
      );
    });

    // This instance picks the change up at once; other instances within the cache lifetime (a minute).
    await this.pointsConfig.refresh();
    return this.view();
  }

  private view(): PointsCapsSettingView {
    const now = this.pointsConfig.capsInPoints;
    const fallback = this.pointsConfig.fallbackPoints;
    return {
      given: now.given,
      received: now.received,
      defaultGiven: fallback.given,
      defaultReceived: fallback.received,
      min: POINTS_CAP_MIN,
      max: POINTS_CAP_MAX,
    };
  }
}
