import { Controller, Get, Param, Req, Res, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { buildWebAppLink } from '../auth/registration/email/web-app-link.util';
import { BlogService } from './blog.service';
import { isPreviewCrawler, renderSharePreview } from './share-preview.util';

// CH-H26: GET /share/articles/:id, the address ShareLinks.tsx shares. A
// link-preview crawler gets a small HTML page with the article's own tags;
// anyone else is redirected to the real page, <WEB_APP_BASE_URL>/blog/<id>.
//
// Public and unauthenticated, like GET /articles/:id: no guard, so only the
// global rate limit applies. It reads through the same service method as that
// route, so a draft and a missing id give the same 404.
@Controller('share/articles')
export class ShareArticlesController {
  constructor(
    private readonly blogService: BlogService,
    private readonly config: ConfigService,
  ) {}

  @Get(':id')
  async share(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const article = await this.blogService.getArticleById(id);

    const webBase = this.config.get<string>('WEB_APP_BASE_URL');
    const segment = encodeURIComponent(article.id);
    const articleUrl = buildWebAppLink(webBase, `/blog/${segment}`, {});
    const fallbackImageUrl = buildWebAppLink(webBase, '/share-image.png', {});
    if (!articleUrl || !fallbackImageUrl) {
      throw new ServiceUnavailableException('Article sharing is not available');
    }

    res.setHeader('X-Robots-Tag', 'noindex, follow');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.vary('User-Agent');

    if (!isPreviewCrawler(req.headers['user-agent'])) {
      res.redirect(302, articleUrl);
      return;
    }

    const shareUrl = buildWebAppLink(
      this.config.get<string>('API_PUBLIC_BASE_URL'),
      `/share/articles/${segment}`,
      {},
    );
    res
      .status(200)
      .type('html')
      .send(
        renderSharePreview({
          title: article.title,
          excerpt: article.excerpt,
          publishedAt: article.publishedAt,
          coverImage: article.coverImage,
          articleUrl,
          shareUrl,
          fallbackImageUrl,
        }),
      );
  }
}
