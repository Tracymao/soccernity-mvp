import { IsUUID } from 'class-validator';

export class CastCompetitionVoteDto {
  @IsUUID()
  entryId!: string;
}
