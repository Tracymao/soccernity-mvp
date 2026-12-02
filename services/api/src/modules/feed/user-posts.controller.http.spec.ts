import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FeedService } from './feed.service';
import { UserPostsController } from './user-posts.controller';

describe('UserPostsController (HTTP layer)', () => {
  let app: INestApplication;
  const feedService = { getUserPosts: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UserPostsController],
      providers: [{ provide: FeedService, useValue: feedService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = { sub: 'viewer-1', role: 'fan' };
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => feedService.getUserPosts.mockReset().mockResolvedValue({ items: [], nextCursor: null }));

  it('GET /users/:id/posts passes the profile id, the token subject and the cursor', async () => {
    await request(app.getHttpServer()).get('/users/owner-1/posts?cursor=abc').expect(200);
    expect(feedService.getUserPosts).toHaveBeenCalledWith('owner-1', 'viewer-1', { cursor: 'abc' });
  });

  it('GET /users/:id/media asks for media only', async () => {
    await request(app.getHttpServer()).get('/users/owner-1/media').expect(200);
    expect(feedService.getUserPosts).toHaveBeenCalledWith('owner-1', 'viewer-1', {}, { mediaOnly: true });
  });

  it('rejects a limit above the max page size with 400', async () => {
    await request(app.getHttpServer()).get('/users/owner-1/posts?limit=999').expect(400);
    expect(feedService.getUserPosts).not.toHaveBeenCalled();
  });
});
