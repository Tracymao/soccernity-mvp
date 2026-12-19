import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// Decision Log #945. The writing half of the edge purge queue: S3StorageService.delete() calls record() for the public
// address of a published file just before it deletes the object. The sending half is EdgePurgeSweepService.
@Injectable()
export class EdgePurgeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Queues `url` to be purged. The same address twice keeps one row: the second call changes nothing (an existing row keeps
   * its attempts and its due time). One INSERT ... ON CONFLICT DO NOTHING, so two callers at once cannot fail on the
   * unique index. It throws on a database error; S3StorageService catches it, because a purge problem must never stop a deletion.
   */
  async record(url: string): Promise<void> {
    await this.prisma.edgePurgeRequest.createMany({ data: [{ url }], skipDuplicates: true });
  }
}
