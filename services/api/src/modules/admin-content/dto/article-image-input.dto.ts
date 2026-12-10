import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

// sprint-6/article-inline-images (Decision Log #866). One image attached to an article. Only the shape is checked here (so a wrong
// type is a 400); the rules with plain messages (alt text, length, placement, the limit of 5) are checked in
// validateArticleImages and answer 422. The array order is the image's position: image 1 is the first entry.
// width and height are still accepted so an older client does not get a 400, but they are IGNORED: the API reads the real size from the
// stored file (sprint-6/a17-followups, Decision Log #870) and never trusts these.
export class ArticleImageInputDto {
  @IsUUID()
  mediaAssetId!: string;

  @IsOptional()
  @IsString()
  alt?: string | null;

  @IsOptional()
  @IsString()
  caption?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20000)
  width?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20000)
  height?: number | null;
}
