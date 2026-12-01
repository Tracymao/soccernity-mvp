import { IsOptional, IsUUID } from 'class-validator';

// POST /competitions/:id/entries. Commentary: {postId} (an existing post, as the Contest's SubmitEntryDto).
// Prediction: an empty body.
export class CreateCompetitionEntryDto {
  @IsOptional()
  @IsUUID()
  postId?: string;
}
