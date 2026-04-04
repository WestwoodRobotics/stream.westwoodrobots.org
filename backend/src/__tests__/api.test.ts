import request from 'supertest';
import { describe, it, expect, beforeAll } from '@jest/globals';
import app from '../index';

const defaultAdminPinHash = '6a95bbab63d587b596398c4bd7e91a132f24032d2007d107e5ea71967724b092';

beforeAll(() => {
  process.env.ADMIN_PIN_HASHES = defaultAdminPinHash;
});

describe('Health Check', () => {
  it('should return health status', async () => {
    const response = await request(app)
      .get('/api/health')
      .expect(200);

    expect(response.body).toHaveProperty('status', 'OK');
    expect(response.body).toHaveProperty('timestamp');
    expect(response.body).toHaveProperty('uptime');
  });
});

describe('Authentication', () => {
  it('returns a token when logging in with the default admin PIN', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ pin: '7890' })
      .expect(200);

    expect(response.body).toHaveProperty('success', true);
    expect(response.body.data).toHaveProperty('token');
    expect(response.body.data.user).toHaveProperty('role', 'admin');
  });

  it('rejects a login attempt with an invalid PIN', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ pin: '0000' })
      .expect(401);

    expect(response.body).toHaveProperty('success', false);
  });

  it('requires a PIN field', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({})
      .expect(400);

    expect(response.body).toHaveProperty('success', false);
  });
});
