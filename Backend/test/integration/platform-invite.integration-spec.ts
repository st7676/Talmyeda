import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { bootstrapTestApp } from './bootstrap-app';
import { responseData } from './http-helpers';
import { startTestMongo, stopTestMongo } from './setup-mongo';
import {
  MailService,
  type MailMessage,
  type MailMode,
} from '../../src/modules/mail/mail.service';

/**
 * POST /platform/institutions/invite — SUPER_ADMIN emails an institution the
 * link to the registration page. No SMTP is configured in tests, so MailService
 * runs in 'log' mode and nothing is delivered.
 */
describe('Platform — invite an institution by email', () => {
  let app: INestApplication<App>;
  let server: ReturnType<INestApplication<App>['getHttpServer']>;
  let superToken: string;
  let sendSpy: jest.SpyInstance<Promise<{ mode: MailMode }>, [MailMessage]>;

  beforeAll(async () => {
    await startTestMongo();
    app = await bootstrapTestApp();
    server = app.getHttpServer();
    sendSpy = jest.spyOn(app.get(MailService), 'send');

    const connection = app.get<Connection>(getConnectionToken());
    await connection.db?.collection('users').insertOne({
      institutionId: null,
      username: 'invite-super',
      passwordHash: await bcrypt.hash('SuperPass123!', 4),
      role: 'SUPER_ADMIN',
      participantId: null,
      staffId: null,
      status: 'Active',
      mustChangePassword: false,
      isDeleted: false,
      deletedAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const login = await request(server)
      .post('/auth/login')
      .send({ username: 'invite-super', password: 'SuperPass123!' })
      .expect(200);
    superToken = responseData<{ accessToken: string }>(login).accessToken;
  }, 60_000);

  afterEach(() => sendSpy.mockClear());

  afterAll(async () => {
    await app.close();
    await stopTestMongo();
  });

  it('sends an email containing the registration link, escaping the institution name', async () => {
    const res = await request(server)
      .post('/platform/institutions/invite')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ email: 'school@example.com', institutionName: '<b>Gym</b>' })
      .expect(201);
    expect(responseData<{ sent: boolean; mode: string }>(res)).toEqual({
      sent: true,
      mode: 'log',
    });

    expect(sendSpy).toHaveBeenCalledTimes(1);
    const msg = sendSpy.mock.calls[0][0];
    expect(msg.to).toBe('school@example.com');
    expect(msg.text).toMatch(/\/register$/m);
    expect(msg.html).toContain('&lt;b&gt;Gym&lt;/b&gt;');
    expect(msg.html).not.toContain('<b>Gym</b>');
  });

  it('rejects an invalid email address', async () => {
    await request(server)
      .post('/platform/institutions/invite')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ email: 'not-an-email' })
      .expect(400);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('is SUPER_ADMIN only', async () => {
    await request(server)
      .post('/platform/institutions/invite')
      .send({ email: 'a@example.com' })
      .expect(401);

    await request(server)
      .post('/institutions/register')
      .send({
        institutionName: 'Invite Test School',
        adminUsername: 'invite-admin',
        adminPassword: 'testpass123',
      })
      .expect(201);
    // A freshly registered institution is Pending and can't log in; flip it
    // to Active like the other integration specs do.
    const connection = app.get<Connection>(getConnectionToken());
    await connection.db
      ?.collection('institutions')
      .updateMany(
        { name: 'Invite Test School' },
        { $set: { status: 'Active' } },
      );
    const adminLogin = await request(server)
      .post('/auth/login')
      .send({ username: 'invite-admin', password: 'testpass123' })
      .expect(200);
    const adminToken = responseData<{ accessToken: string }>(
      adminLogin,
    ).accessToken;

    await request(server)
      .post('/platform/institutions/invite')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'a@example.com' })
      .expect(403);
    expect(sendSpy).not.toHaveBeenCalled();
  });
});
