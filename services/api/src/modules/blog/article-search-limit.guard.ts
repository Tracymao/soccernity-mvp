import { ExecutionContext, Injectable } from '@nestjs/common';
import { AnonymousIpLimit, AnonymousIpLimitGuard } from '../../rate-limit/anonymous-ip-limit';
import { ARTICLE_SEARCH_IP_LIMIT } from './blog.constants';

// GET /articles?q= reads article bodies, so it is limited per address. Listing articles without q is not limited.
// The article routes take no sign-in, so every text query is counted.
@Injectable()
export class ArticleSearchLimitGuard extends AnonymousIpLimitGuard {
  canActivate(context: ExecutionContext): Promise<boolean> {
    const { query } = context.switchToHttp().getRequest<{ query?: { q?: unknown } }>();
    return query?.q === undefined ? Promise.resolve(true) : super.canActivate(context);
  }
}

export const ArticleSearchLimit = () => AnonymousIpLimit(ARTICLE_SEARCH_IP_LIMIT);
