import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthThrottlerGuard } from '../auth/rate-limit/auth-throttler.guard';
import { GuardianRosterController } from './roster.controller';
import { RosterService } from './roster.service';

// W1-C: the guardian's membership-approval link names a child and a team; the answer is never cached, whether it is
// the page data or a rejection of the token.
describe('GuardianRosterController: no-store (W1-C)', () => {
  let app: INestApplication;
  const roster = { guardianView: jest.fn(), guardianDecide: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GuardianRosterController],
      providers: [{ provide: RosterService, useValue: roster }],
    })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(async () => app.close());

  it('GET carries Cache-Control: no-store on success', async () => {
    roster.guardianView.mockResolvedValueOnce({ playerName: 'Sam' });
    const res = await request(app.getHttpServer()).get('/public/grassroots/membership-approval?token=t').expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('GET carries it on a rejection too', async () => {
    roster.guardianView.mockRejectedValueOnce(Object.assign(new Error('bad'), { getStatus: () => 400 }));
    const res = await request(app.getHttpServer()).get('/public/grassroots/membership-approval?token=bad');
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('takes the token from the X-Consent-Token header (the page reads it from the link fragment), and still from ?token=', async () => {
    roster.guardianView.mockResolvedValue({ playerName: 'Sam' });
    const res = await request(app.getHttpServer())
      .get('/public/grassroots/membership-approval')
      .set('X-Consent-Token', 'row.secret')
      .expect(200);
    expect(roster.guardianView).toHaveBeenLastCalledWith('row.secret');
    expect(res.headers['cache-control']).toContain('no-store');
    await request(app.getHttpServer()).get('/public/grassroots/membership-approval?token=row.old').expect(200);
    expect(roster.guardianView).toHaveBeenLastCalledWith('row.old');
  });
});
