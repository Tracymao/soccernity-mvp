import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

// GET /admin/users/dob-correction-requests: the corrections waiting for a second approver. Section 5.5: keyset-paginated,
// opaque cursor, default 20 / max 50.
export class ListDobCorrectionRequestsQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
