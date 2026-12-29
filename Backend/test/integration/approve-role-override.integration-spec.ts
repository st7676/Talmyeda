import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { App } from 'supertest/types';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { bootstrapTestApp } from './bootstrap-app';
import { responseData } from './http-helpers';
import { startTestMongo, stopTestMongo } from './setup-mongo';

interface ApproveResult {
  entityType: string;
  participantId?: string;
  staffId?: string;
  droppedFields: string[];
}

/**
 * The approving Administrator has the final say on whether a registrant is a
 * Participant or Staff member, regardless of which join link they used.
 */
describe('Registration approval — Admin can override the requested role', () => {
  let app: INestApplication<App>;
  let server: ReturnType<INestApplication<App>['getHttpServer']>;
  let adminToken: string;
  let institutionId: string;
  let gradeKey: string;

  beforeAll(async () => {
    await startTestMongo();
    app = await bootstrapTestApp();
    server = app.getHttpServer();

    const reg = await request(server)
      .post('/institutions/register')
      .send({
        institutionName: 'Override School',
        adminUsername: 'override-admin',
        adminPassword: 'testpass123',
        contactPerson: {
          name: 'Test Contact',
          role: 'Administrator',
          phone: '050-0000000',
          email: 'override-admin@example.com',
        },
      })
      .expect(201);
    institutionId = responseData<{ institutionId: string }>(reg).institutionId;

    const login = await request(server)
      .post('/auth/login')
      .send({ username: 'override-admin', password: 'testpass123' });
    adminToken = responseData<{ accessToken: string }>(login).accessToken;

    await request(server)
      .put('/institutions/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ selfRegistrationEnabled: true })
      .expect(200);

    // Same Pending -> Active shortcut as the other integration specs.
    const connection = app.get<Connection>(getConnectionToken());
    await connection.db
      ?.collection('institutions')
      .updateOne(
        { _id: new Types.ObjectId(institutionId) },
        { $set: { status: 'Active' } },
      );

    // A custom field that exists only on Participant.
    const field = await request(server)
      .post('/field-definitions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        displayName: 'Grade',
        entityType: 'Participant',
        fieldType: 'Text',
      })
      .expect(201);
    gradeKey = responseData<{ internalKey: string }>(field).internalKey;
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await stopTestMongo();
  });

  async function submitParticipantRequest(firstName: string) {
    const res = await request(server)
      .post('/registration-requests')
      .send({
        institutionId,
        entityType: 'Participant',
        firstName,
        lastName: 'Tester',
        customFields: [{ k: gradeKey, v: '5' }],
      })
      .expect(201);
    return responseData<{ _id: string }>(res)._id;
  }

  const approve = (id: string, body: Record<string, unknown>) =>
    request(server)
      .post(`/registration-requests/${id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send(body);

  it('approving as Staff creates a Staff record, not a Participant, and reports dropped fields', async () => {
    const id = await submitParticipantRequest('Dana');
    const res = await approve(id, { entityType: 'Staff' }).expect(201);
    const result = responseData<ApproveResult>(res);

    expect(result.entityType).toBe('Staff');
    expect(result.staffId).toEqual(expect.any(String));
    expect(result.participantId).toBeUndefined();
    // "Grade" only exists on Participant, so it can't be copied to Staff.
    expect(result.droppedFields).toEqual(['Grade']);

    const staff = await request(server)
      .get('/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const names = responseData<{ items: { firstName: string }[] }>(
      staff,
    ).items.map((s) => s.firstName);
    expect(names).toContain('Dana');
  });

  it('without an override the requested type is kept and fields are copied', async () => {
    const id = await submitParticipantRequest('Eli');
    const res = await approve(id, {}).expect(201);
    const result = responseData<ApproveResult>(res);

    expect(result.entityType).toBe('Participant');
    expect(result.participantId).toEqual(expect.any(String));
    expect(result.droppedFields).toEqual([]);
  });

  it('a required field missing on the approved type blocks approval and leaves the request pending', async () => {
    await request(server)
      .post('/field-definitions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        displayName: 'Badge number',
        entityType: 'Staff',
        fieldType: 'Text',
        required: true,
      })
      .expect(201);
    const id = await submitParticipantRequest('Noa');

    await approve(id, { entityType: 'Staff' }).expect(400);
    // Nothing was consumed: it can still be approved as the requested type.
    await approve(id, {}).expect(201);
  });

  it('rejects an invalid entityType override', async () => {
    const id = await submitParticipantRequest('Gil');
    await approve(id, { entityType: 'Group' }).expect(400);
  });
});
