import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthThrottlerGuard } from '../auth/rate-limit/auth-throttler.guard';
import { GuardianFeatureController } from './talents-consent.controller';
import { TalentsConsentService } from './talents-consent.service';

// W1-C: the guardian's feature-consent link names a child and a clip; the answer is never cached.
describe('GuardianFeatureController: no-store (W1-C)', () => {
  let app: INestApplication;
  const consent = { guardianView: jest.fn(), guardianDecide: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GuardianFeatureController],
      providers: [{ provide: TalentsConsentService, useValue: consent }],
    })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(async () => app.close());

  it('GET carries Cache-Control: no-store on success', async () => {
    consent.guardianView.mockResolvedValueOnce({ playerName: 'Sam' });
    const res = await request(app.getHttpServer()).get('/public/talents/guardian-feature?token=t').expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('GET carries it on a rejection too', async () => {
    consent.guardianView.mockRejectedValueOnce(new Error('bad token'));
    const res = await request(app.getHttpServer()).get('/public/talents/guardian-feature?token=bad');
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('takes the token from the X-Consent-Token header (the page reads it from the link fragment), and still from ?token=', async () => {
    consent.guardianView.mockResolvedValue({ name: '@kid' });
    const res = await request(app.getHttpServer())
      .get('/public/talents/guardian-feature')
      .set('X-Consent-Token', 'post.secret')
      .expect(200);
    expect(consent.guardianView).toHaveBeenLastCalledWith('post.secret');
    expect(res.headers['cache-control']).toContain('no-store');
    await request(app.getHttpServer()).get('/public/talents/guardian-feature?token=post.old').expect(200);
    expect(consent.guardianView).toHaveBeenLastCalledWith('post.old');
  });
});
