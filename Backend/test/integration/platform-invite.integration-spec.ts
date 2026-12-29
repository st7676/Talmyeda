import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { UsersService } from '../../src/modules/users/users.service';
import { bootstrapTestApp } from './bootstrap-app';
import { responseData } from './http-helpers';
import { startTestMongo, stopTestMongo } from './setup-mongo';
import {
  MailService,
  type MailMessage,
  type MailMode,
} from '../../src/modules/mail/mail.service';

/**
 * Personal institution invitations: the SUPER_ADMIN creates an institution
 * (status Invited) and emails its owner a single-use, expiring link
 * (/register?invite=<token>). No SMTP is configured in tests, so MailService
 * runs in 'log' mode and nothing is delivered.
 */
describe('Platform — personal invitation links for institutions', () => {
  let app: INestApplication<App>;
  let server: ReturnType<INestApplication<App>['getHttpServer']>;
  let connection: Connection;
  let superToken: string;
  let sendSpy: jest.SpyInstance<Promise<{ mode: MailMode }>, [MailMessage]>;

  beforeAll(async () => {
    await startTestMongo();
    app = await bootstrapTestApp();
    server = app.getHttpServer();
    connection = app.get<Connection>(getConnectionToken());
    sendSpy = jest.spyOn(app.get(MailService), 'send');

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

  const invite = (body: Record<string, unknown>, includeContactPerson = true) =>
    request(server)
      .post('/platform/institutions/invite')
      .set('Authorization', `Bearer ${superToken}`)
      .send(
        includeContactPerson
          ? {
              ...body,
              contactPerson: {
                name: 'Invitation Contact',
                role: 'Owner',
                phone: '050-0000000',
                email: body.email,
              },
            }
          : body,
      );

  /** Pulls the personal token out of the last email that was sent. */
  const lastToken = (): string => {
    const calls = sendSpy.mock.calls;
    const msg = calls[calls.length - 1][0];
    const match = /\/register\?invite=([\w-]+)/.exec(msg.text);
    expect(match).not.toBeNull();
    return (match as RegExpExecArray)[1];
  };

  it('creates an Invited institution and emails a personal link (name escaped in HTML)', async () => {
    const res = await invite({
      email: 'school@example.com',
      institutionName: '<b>Gym</b>',
    }).expect(201);
    const body = responseData<{
      sent: boolean;
      mode: string;
      institutionId: string;
    }>(res);
    expect(body.sent).toBe(true);
    expect(body.mode).toBe('log');

    expect(sendSpy).toHaveBeenCalledTimes(1);
    const msg = sendSpy.mock.calls[0][0];
    expect(msg.to).toBe('school@example.com');
    expect(msg.html).toContain('&lt;b&gt;Gym&lt;/b&gt;');
    expect(msg.html).not.toContain('<b>Gym</b>');
    expect(lastToken().length).toBeGreaterThan(30);

    const list = await request(server)
      .get('/platform/institutions?status=Invited')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    const items = responseData<{
      items: {
        _id: string;
        status: string;
        inviteTokenHash?: string;
        contactPerson?: unknown;
      }[];
    }>(list).items;
    const row = items.find((i) => i._id === body.institutionId);
    expect(row?.status).toBe('Invited');
    expect(row?.contactPerson).toEqual({
      name: 'Invitation Contact',
      role: 'Owner',
      phone: '050-0000000',
      email: 'school@example.com',
    });
    // The token hash must never leave the server.
    expect(row?.inviteTokenHash).toBeUndefined();
  });

  it('the link identifies the institution, and claiming it activates THAT institution', async () => {
    const res = await invite({
      email: 'a@example.com',
      institutionName: 'Claim School',
    }).expect(201);
    const { institutionId } = responseData<{ institutionId: string }>(res);
    const token = lastToken();

    const info = await request(server)
      .get(`/institutions/invite/${token}`)
      .expect(200);
    expect(responseData<{ institutionName: string }>(info)).toEqual({
      institutionName: 'Claim School',
    });

    // Weak password is rejected and does not burn the invitation.
    await request(server)
      .post(`/institutions/invite/${token}/claim`)
      .send({ adminUsername: 'claim-admin', adminPassword: 'short' })
      .expect(400);

    const claim = await request(server)
      .post(`/institutions/invite/${token}/claim`)
      .send({ adminUsername: 'claim-admin', adminPassword: 'testpass123' })
      .expect(201);
    expect(
      responseData<{ institutionId: string; status: string }>(claim),
    ).toEqual({ institutionId, status: 'Active' });

    // The new admin can log in and belongs to the invited institution.
    const login = await request(server)
      .post('/auth/login')
      .send({ username: 'claim-admin', password: 'testpass123' })
      .expect(200);
    const adminToken = responseData<{ accessToken: string }>(login).accessToken;
    const me = await request(server)
      .get('/institutions/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(
      responseData<{ institution: { _id: string; name: string } }>(me)
        .institution,
    ).toMatchObject({ _id: institutionId, name: 'Claim School' });

    // Single use.
    await request(server).get(`/institutions/invite/${token}`).expect(404);
    await request(server)
      .post(`/institutions/invite/${token}/claim`)
      .send({ adminUsername: 'second', adminPassword: 'testpass123' })
      .expect(404);
  });

  it('rejects unknown and expired tokens', async () => {
    await request(server)
      .get('/institutions/invite/not-a-real-token')
      .expect(404);

    const res = await invite({
      email: 'b@example.com',
      institutionName: 'Expired School',
    }).expect(201);
    const { institutionId } = responseData<{ institutionId: string }>(res);
    const token = lastToken();
    await connection.db
      ?.collection('institutions')
      .updateOne(
        { _id: new Types.ObjectId(institutionId) },
        { $set: { inviteExpiresAt: new Date(Date.now() - 1000) } },
      );
    await request(server).get(`/institutions/invite/${token}`).expect(404);
    await request(server)
      .post(`/institutions/invite/${token}/claim`)
      .send({ adminUsername: 'late', adminPassword: 'testpass123' })
      .expect(404);
  });

  it('resend-invite issues a fresh link and invalidates the old one', async () => {
    const res = await invite({
      email: 'c@example.com',
      institutionName: 'Resend School',
    }).expect(201);
    const { institutionId } = responseData<{ institutionId: string }>(res);
    const oldToken = lastToken();

    await request(server)
      .post(`/platform/institutions/${institutionId}/resend-invite`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(201);
    const newToken = lastToken();
    expect(newToken).not.toBe(oldToken);
    expect(sendSpy.mock.calls[1][0].to).toBe('c@example.com');

    await request(server).get(`/institutions/invite/${oldToken}`).expect(404);
    await request(server).get(`/institutions/invite/${newToken}`).expect(200);

    // Once claimed it can no longer be re-invited.
    await request(server)
      .post(`/institutions/invite/${newToken}/claim`)
      .send({ adminUsername: 'resend-admin', adminPassword: 'testpass123' })
      .expect(201);
    await request(server)
      .post(`/platform/institutions/${institutionId}/resend-invite`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(409);
  });

  it('claiming clears the invite email atomically; a failed claim restores it', async () => {
    const res = await invite({
      email: 'keep@example.com',
      institutionName: 'Email School',
    }).expect(201);
    const { institutionId } = responseData<{ institutionId: string }>(res);
    const token = lastToken();
    const institutions = connection.db?.collection('institutions');
    const find = () =>
      institutions?.findOne({ _id: new Types.ObjectId(institutionId) });

    // Simulate a failure while creating the admin user (after the atomic activation).
    const usersService = app.get(UsersService);
    const failing = jest
      .spyOn(usersService, 'createRaw')
      .mockRejectedValueOnce(new Error('boom'));
    await request(server)
      .post(`/institutions/invite/${token}/claim`)
      .send({ adminUsername: 'email-admin', adminPassword: 'testpass123' })
      .expect(500);
    failing.mockRestore();
    const restored = await find();
    expect(restored?.status).toBe('Invited');
    expect(restored?.inviteEmail).toBe('keep@example.com');

    await request(server)
      .post(`/institutions/invite/${token}/claim`)
      .send({ adminUsername: 'email-admin', adminPassword: 'testpass123' })
      .expect(201);
    const claimed = await find();
    expect(claimed?.status).toBe('Active');
    expect(claimed?.inviteEmail).toBeNull();
  });

  it('validates the body', async () => {
    await invite({ email: 'not-an-email', institutionName: 'X' }).expect(400);
    await invite({ email: 'x@example.com' }).expect(400);
    await invite({ email: 'x@example.com', institutionName: '' }).expect(400);
    await invite(
      { email: 'x@example.com', institutionName: 'X' },
      false,
    ).expect(400);
    await invite(
      {
        email: 'x@example.com',
        institutionName: 'X',
        contactPerson: {
          name: 'Contact',
          role: '',
          phone: '050-0000000',
          email: 'x@example.com',
        },
      },
      false,
    ).expect(400);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('inviting is SUPER_ADMIN only', async () => {
    await request(server)
      .post('/platform/institutions/invite')
      .send({ email: 'a@example.com', institutionName: 'X' })
      .expect(401);

    await request(server)
      .post('/institutions/register')
      .send({
        institutionName: 'Plain Admin School',
        adminUsername: 'plain-admin',
        adminPassword: 'testpass123',
        contactPerson: {
          name: 'Plain Contact',
          role: 'Administrator',
          phone: '050-0000000',
          email: 'plain@example.com',
        },
      })
      .expect(201);
    await connection.db
      ?.collection('institutions')
      .updateMany(
        { name: 'Plain Admin School' },
        { $set: { status: 'Active' } },
      );
    const adminLogin = await request(server)
      .post('/auth/login')
      .send({ username: 'plain-admin', password: 'testpass123' })
      .expect(200);
    const adminToken = responseData<{ accessToken: string }>(
      adminLogin,
    ).accessToken;
    await request(server)
      .post('/platform/institutions/invite')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'a@example.com', institutionName: 'X' })
      .expect(403);
    expect(sendSpy).not.toHaveBeenCalled();
  });
});
