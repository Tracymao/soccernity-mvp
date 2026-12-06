import * as fs from 'node:fs';
import * as path from 'node:path';
import 'reflect-metadata';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ADMIN_ROLES_KEY } from '../admin/guards/admin-roles.decorator';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.controller\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}
it('lists', () => {
  const lines: string[] = [];
  for (const f of walk(path.join(__dirname, '..'))) {
    const mod = require(f);
    for (const cls of Object.values(mod) as any[]) {
      if (typeof cls !== 'function') continue;
      const base = Reflect.getMetadata(PATH_METADATA, cls);
      if (base === undefined) continue;
      const g = (Reflect.getMetadata(GUARDS_METADATA, cls) ?? []) as unknown[];
      for (const k of Object.getOwnPropertyNames(cls.prototype)) {
        const h = cls.prototype[k];
        if (typeof h !== 'function' || Reflect.getMetadata(METHOD_METADATA, h) === undefined) continue;
        const hg = (Reflect.getMetadata(GUARDS_METADATA, h) ?? []) as unknown[];
        const admin = [...g, ...hg].includes(AdminJwtAuthGuard);
        if (!admin) continue;
        const roles = Reflect.getMetadata(ADMIN_ROLES_KEY, h) ?? Reflect.getMetadata(ADMIN_ROLES_KEY, cls);
        lines.push(`${path.basename(f)} ${cls.name}.${k} ${base}/${Reflect.getMetadata(PATH_METADATA, h)} roles=${roles ? roles.join(',') : 'NONE'}`);
      }
    }
  }
  fs.writeFileSync('/tmp/claude-0/s/441157467349/scratchpad/routes.txt', lines.join('\n'));
});
