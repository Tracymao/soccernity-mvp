import * as dotenv from 'dotenv';
import * as path from 'path';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { ArticleImageSizeReader } from '../modules/admin-content/article-image-size.service';
import { S3StorageService } from '../storage/s3-storage.service';

// sprint-6/a17-followups (Decision Log #876). One-off: fills width and height for ArticleImage rows that have none, reading the
// size from the stored file exactly as the API now does on create and edit.
//   node dist/scripts/backfill-article-image-sizes.js --dry-run
//   node dist/scripts/backfill-article-image-sizes.js --yes
// A row whose file cannot be read is left as it is and listed, never guessed. Safe to run twice (it only touches rows still without a
// size). Reads the root .env like the other scripts (variables already set win). A real run needs --yes.
// There are probably no such rows (the feature only just shipped and the admin form measured sizes in the browser); the dry run says.
async function main(): Promise<void> {
  dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
  const apply = process.argv.includes('--yes');
  if (!apply && !process.argv.includes('--dry-run')) {
    console.error('Pass --dry-run to see what would change, or --yes to write it.');
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.articleImage.findMany({
      where: { OR: [{ width: null }, { height: null }] },
      select: { id: true, articleId: true, position: true, mediaAsset: { select: { key: true } } },
    });
    console.log(`${rows.length} article image row(s) without a size.`);
    if (rows.length === 0) return;
    const reader = new ArticleImageSizeReader(new S3StorageService(new ConfigService()));
    let filled = 0;
    const unreadable: string[] = [];
    for (const row of rows) {
      const size = await reader.read(row.mediaAsset.key);
      if (!size) {
        unreadable.push(`${row.id} (article ${row.articleId}, image ${row.position})`);
        continue;
      }
      if (apply) await prisma.articleImage.update({ where: { id: row.id }, data: size });
      filled += 1;
    }
    console.log(`${apply ? 'Filled' : 'Would fill'} ${filled}; could not read ${unreadable.length}.`);
    for (const line of unreadable) console.log(`  left as it is: ${line}`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
