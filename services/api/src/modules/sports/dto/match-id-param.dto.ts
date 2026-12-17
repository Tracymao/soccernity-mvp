import { Matches } from 'class-validator';
import { MATCH_ID_PATTERN } from './sports-params';

// :id on /sports/matches/:id/... (and :matchId on /sports/highlights/:matchId, through MatchHighlightsParamDto).
export class MatchIdParamDto {
  @Matches(MATCH_ID_PATTERN, { message: 'id is not a valid match id' })
  id!: string;
}

export class MatchHighlightsParamDto {
  @Matches(MATCH_ID_PATTERN, { message: 'matchId is not a valid match id' })
  matchId!: string;
}
