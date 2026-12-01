import { IsIn, IsOptional } from 'class-validator';
import { FeedQueryDto } from '../../feed/dto/feed-query.dto';

export const COMPETITION_SECTIONS = ['open', 'voting', 'closed', 'past'] as const;
export type CompetitionSection = (typeof COMPETITION_SECTIONS)[number];

// GET /competitions?section=&cursor=&limit= . A cursor belongs to one section, so it needs `section`.
export class ListCompetitionsQueryDto extends FeedQueryDto {
  @IsOptional()
  @IsIn(COMPETITION_SECTIONS)
  section?: CompetitionSection;
}
