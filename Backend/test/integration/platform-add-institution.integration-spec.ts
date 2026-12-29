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

/**
 * SUPER_ADMIN "add institution" flow: POST /platform/institutions creates an
 * Active institution + its first Administrator directly, with no approval
 * step (unlike public POST /institutions/register, which stays Pending).
 */
describe('Platform — SUPER_ADMIN adds an institution directly', () => {
  let app: INestApplication<App>;
  let server: ReturnType<INestApplication<App>['getHttpServer']>;
  let superToken: string;

  const body = {
    institutionName: 'Direct Add School',
    adminUsername: 'direct-admin',
    adminPassword: 'testpass123',
    contactPerson: {
      name: 'Direct Contact',
      role: 'Administrator',
      phone: '050-0000000',
      email: 'direct@example.com',
    },
  };

  beforeAll(async () => {
    await startTestMongo();
    app = await bootstrapTestApp();
    server = app.getHttpServer();

    // SUPER_ADMIN is provisioned out of band (no API creates one) — same
    // direct insert as scripts/seed-super-admin.ts.
    const connection = app.get<Connection>(getConnectionToken());
    await connection.db?.collection('users').insertOne({
      institutionId: null,
      username: 'test-super',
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
    const loginRes = await request(server)
      .post('/auth/login')
      .send({ username: 'test-super', password: 'SuperPass123!' })
      .expect(200);
    superToken = responseData<{ accessToken: string }>(loginRes).accessToken;
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await stopTestMongo();
  });

  it('creates an Active institution whose admin can log in immediately', async () => {
    const res = await request(server)
      .post('/platform/institutions')
      .set('Authorization', `Bearer ${superToken}`)
      .send(body)
      .expect(201);
    const created = responseData<{ institutionId: string; status: string }>(
      res,
    );
    expect(created.status).toBe('Active');

    const listRes = await request(server)
      .get('/platform/institutions?status=Active')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    const items = responseData<{
      items: {
        _id: string;
        contactPerson: {
          name: string;
          role: string;
          phone: string;
          email: string;
        };
      }[];
    }>(listRes).items;
    expect(
      items.find((item) => item._id === created.institutionId)?.contactPerson,
    ).toEqual(body.contactPerson);

    await request(server)
      .post('/auth/login')
      .send({ username: body.adminUsername, password: body.adminPassword })
      .expect(200);
  });

  it('does not accept the public form honeypot field', async () => {
    await request(server)
      .post('/platform/institutions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ ...body, institutionName: 'Honeypot School', website: 'x.com' })
      .expect(400);
  });

  it('rejects unauthenticated callers and non-SUPER_ADMIN users', async () => {
    await request(server).post('/platform/institutions').send(body).expect(401);

    const adminLogin = await request(server)
      .post('/auth/login')
      .send({ username: body.adminUsername, password: body.adminPassword });
    const adminToken = responseData<{ accessToken: string }>(
      adminLogin,
    ).accessToken;
    await request(server)
      .post('/platform/institutions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...body, institutionName: 'Other', adminUsername: 'other' })
      .expect(403);
  });

  it('validates the body (short password)', async () => {
    await request(server)
      .post('/platform/institutions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ ...body, adminUsername: 'x', adminPassword: 'short' })
      .expect(400);
  });

  it('requires complete contact details when directly adding an institution', async () => {
    const bodyWithoutContact = {
      institutionName: body.institutionName,
      adminUsername: body.adminUsername,
      adminPassword: body.adminPassword,
    };
    await request(server)
      .post('/platform/institutions')
      .set('Authorization', `Bearer ${superToken}`)
      .send(bodyWithoutContact)
      .expect(400);

    await request(server)
      .post('/platform/institutions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        ...body,
        contactPerson: { ...body.contactPerson, role: '' },
      })
      .expect(400);
  });
});
