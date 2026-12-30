import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { HOLD_REASON_MAX_LENGTH } from '../../account-hold/hold.service';
import { REPORT_ACTIONS, ReportAction } from '../moderation.constants';

// PATCH /admin/moderation/reports/:id — Section 4.8's literal
// `PATCH /admin/moderation/reports` line, given a real request shape.
export class ActionReportDto {
  @IsIn(REPORT_ACTIONS)
  action!: ReportAction;

  // OPTIONAL, and only with `dismissed` (founder decision 2026-12-23) or `content_removed` (founder decision
  // 2026-12-30): why the moderator did it. Same bound as the other moderation reasons. Kept in the action-log row's notes.
  @IsOptional()
  @IsString()
  @MaxLength(HOLD_REASON_MAX_LENGTH)
  reason?: string;
}
