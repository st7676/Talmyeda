import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { App } from 'supertest/types';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { bootstrapTestApp } from './bootstrap-app';
import { responseData } from './http-helpers';
import { startTestMongo, stopTestMongo } from './setup-mongo';

/**
 * Public POST /institutions/register creates an institution + admin user per
 * call, so it has a honeypot field and a tight per-IP rate limit.
 */
describe('Institution registration — spam protection', () => {
  let app: INestApplication<App>;
  let server: ReturnType<INestApplication<App>['getHttpServer']>;

  const valid = (n: number) => ({
    institutionName: `Spam Test School ${n}`,
    adminUsername: `spam-admin-${n}`,
    adminPassword: 'testpass123',
    contactPerson: {
      name: `Contact ${n}`,
      role: 'Administrator',
      phone: '050-0000000',
      email: `contact-${n}@example.com`,
    },
  });

  beforeAll(async () => {
    await startTestMongo();
    app = await bootstrapTestApp();
    server = app.getHttpServer();
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await stopTestMongo();
  });

  it('silently drops a request whose honeypot field is filled (no institution created)', async () => {
    const { institutionName, adminUsername, adminPassword } = valid(0);
    const res = await request(server)
      .post('/institutions/register')
      .send({
        institutionName,
        adminUsername,
        adminPassword,
        website: 'http://spam.example',
      })
      .expect(201);
    expect(responseData<{ status: string }>(res).status).toBe('Pending');

    const connection = app.get<Connection>(getConnectionToken());
    const count = await connection.db
      ?.collection('institutions')
      .countDocuments({ name: valid(0).institutionName });
    expect(count).toBe(0);
  });

  it('accepts real registrations (empty honeypot) until the per-IP hourly cap, then 429', async () => {
    // The honeypot request above also counts toward the cap (4 left of 5).
    for (let n = 1; n <= 4; n++) {
      await request(server)
        .post('/institutions/register')
        .send({ ...valid(n), website: '' })
        .expect(201);
    }
    await request(server)
      .post('/institutions/register')
      .send(valid(5))
      .expect(429);
  });
});
