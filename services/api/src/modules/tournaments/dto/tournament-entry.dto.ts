import { IsUUID } from 'class-validator';

export class SubmitTournamentEntryDto {
  @IsUUID()
  tournamentId!: string;

  @IsUUID()
  areaId!: string;
}

