import { IsInt, Max, Min } from 'class-validator';

export class SetPredictionDto {
  @IsInt()
  @Min(0)
  @Max(99)
  homeGoals!: number;

  @IsInt()
  @Min(0)
  @Max(99)
  awayGoals!: number;
}
