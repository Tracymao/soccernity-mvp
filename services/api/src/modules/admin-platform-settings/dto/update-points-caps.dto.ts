import { IsInt, Max, Min } from 'class-validator';
import { POINTS_CAP_MAX, POINTS_CAP_MIN } from '../../points/points-config.service';

// PUT /admin/settings/points-caps (CH-H53, Decision Log #862): both caps, whole points per day, 1 to 1000.
export class UpdatePointsCapsDto {
  /** Points a user can GIVE per day through likes and comments. */
  @IsInt()
  @Min(POINTS_CAP_MIN)
  @Max(POINTS_CAP_MAX)
  given!: number;

  /** Points a user can RECEIVE per day through likes and comments on their posts. */
  @IsInt()
  @Min(POINTS_CAP_MIN)
  @Max(POINTS_CAP_MAX)
  received!: number;
}
