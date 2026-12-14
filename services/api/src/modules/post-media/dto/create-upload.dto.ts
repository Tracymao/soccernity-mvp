import { IsInt, IsString, Max, MaxLength, Min } from 'class-validator';

// POST /media/uploads (backend/w14-post-media-pipeline; Decision Log #419). The client DECLARES the type
// and exact size of the file it is about to send; the one-time link is bound to both, and the server
// re-checks both against the bytes that actually arrive. The per-kind limits are in configuration, not
// here (a static decorator cannot read configuration), so this DTO only bounds the shape; the service
// enforces the real limit.
//
// backend/media-privacy-vetting-followups (B-259): the HEIC/HEIF types are let THROUGH this validator on
// purpose (they are not accepted) so the service can refuse them with their own plain, coded message instead
// of the generic "must be one of the following values" validation error.
//
// Decision Log #925: the same applies to every OTHER type (a PDF, a GIF, a Word file, an empty type). The DTO used
// to list the allowed types with @IsIn, so those got the generic validation 400 with no `code`, and the web showed
// "Check your connection" for it. The DTO now only requires a string; `createUpload` refuses any type it does not
// accept with the coded 400 `unsupported_file` (and `heic_not_supported` for HEIC/HEIF). Which types are allowed has
// not changed (POST_MEDIA_CONTENT_TYPES). A missing or non-string contentType is still a validation 400.
export class CreateUploadDto {
  @IsString()
  @MaxLength(255)
  contentType!: string;

  @IsInt()
  @Min(1)
  @Max(2 * 1024 * 1024 * 1024)
  size!: number;
}
