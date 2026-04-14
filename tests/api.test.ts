import request from 'supertest';
import sinon from 'sinon';
import bcrypt from 'bcrypt';
import app from '../src/app';

import { UserModel } from '../src/models/user.model';
import { OtpModel } from '../src/models/otp.model';
import { DriverModel } from '../src/models/driver.model';
import { RideModel } from '../src/models/ride.model';
import { LocationModel } from '../src/models/location.model';

describe('Ride Booking API — Full Test Suite', () => {
  let authToken = '';

  beforeAll(() => {
    // Mock Mongoose methods so tests run without a real database
    sinon.stub(OtpModel, 'deleteMany').resolves(true as any);
    sinon.stub(OtpModel, 'create').resolves({} as any);
    sinon.stub(OtpModel, 'findOne').resolves({ otpHash: 'faked', _id: '123' } as any);
    sinon.stub(OtpModel, 'deleteOne').resolves(true as any);
    sinon.stub(bcrypt, 'compare').resolves(true as any);

    sinon.stub(UserModel, 'findOne').resolves(null);
    sinon.stub(UserModel, 'create').resolves({
      _id: '507f191e810c19729de860ea',
      username: 'TestUser',
      mobileNumber: '1234567890'
    } as any);

    const mockDriver = {
      _id: '507f1f77bcf86cd799439011',
      username: 'DriverTest',
      vehicleDetails: 'Car',
      isAvailable: true,
      save: sinon.stub().resolves()
    };

    sinon.stub(DriverModel, 'findOne').resolves(mockDriver as any);
    sinon.stub(DriverModel, 'find').returns({ select: sinon.stub().resolves([mockDriver]) } as any);
    sinon.stub(DriverModel, 'findByIdAndUpdate').resolves(mockDriver as any);

    sinon.stub(RideModel, 'create').resolves({ _id: '507f1f77bcf86cd799439012' } as any);
    sinon.stub(RideModel, 'findById').resolves({
      _id: '507f1f77bcf86cd799439012',
      status: 'PENDING',
      userId: '507f191e810c19729de860ea',
      assignedDriverId: null,
      save: sinon.stub().resolves()
    } as any);
    sinon.stub(RideModel, 'findByIdAndUpdate').resolves({} as any);
    sinon.stub(LocationModel, 'findOneAndUpdate').resolves(true as any);
  });

  afterAll(() => {
    sinon.restore();
  });

  // ═══════════════════════════════════════════
  // Module 1: User Registration & OTP Flow
  // ═══════════════════════════════════════════
  describe('Module 1 — Registration & OTP', () => {
    it('POST /api/register-user → should send OTP', async () => {
      const res = await request(app)
        .post('/api/register-user')
        .send({ username: 'TestUser', mobileNumber: '1234567890' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('OTP sent');
    });

    it('POST /api/verify-otp → should return JWT token', async () => {
      const res = await request(app)
        .post('/api/verify-otp')
        .send({ mobileNumber: '1234567890', otp: '123456' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toHaveProperty('id', '507f191e810c19729de860ea');

      authToken = res.body.token;
    });

    it('POST /api/verify-otp → should reject invalid payload', async () => {
      const res = await request(app)
        .post('/api/verify-otp')
        .send({ mobileNumber: 'str' }); // missing otp, bad format

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error).toBe('Validation Error');
    });
  });

  // ═══════════════════════════════════════════
  // Module 2: Driver Permissions
  // ═══════════════════════════════════════════
  describe('Module 2 — Driver Permissions', () => {
    it('GET /api/driver/permissions → should return 3 permissions', async () => {
      const res = await request(app).get('/api/driver/permissions');

      expect(res.status).toBe(200);
      expect(res.body.permissions).toHaveLength(3);
      expect(res.body.permissions[0].type).toBe('LOCATION');
      expect(res.body.permissions[1].type).toBe('NOTIFICATIONS');
      expect(res.body.permissions[2].type).toBe('AUDIO');
    });
  });

  // ═══════════════════════════════════════════
  // Module 3: Authentication Guards
  // ═══════════════════════════════════════════
  describe('Module 3 — Auth Guards', () => {
    it('POST /api/update-location → should reject without token', async () => {
      const res = await request(app)
        .post('/api/update-location')
        .send({
          clientId: 'user_123',
          clientType: 'user',
          latitude: 40.7128,
          longitude: -74.0060,
          timestamp: new Date().toISOString()
        });

      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Authentication required');
    });

    it('POST /api/book-ride → should reject without token', async () => {
      const res = await request(app)
        .post('/api/book-ride')
        .send({
          userId: '507f191e810c19729de860ea',
          seats: 2,
          pickupLocation: { lat: 40.7128, lng: -74.0060 },
          destination: { lat: 34.0522, lng: -118.2437 }
        });

      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Authentication required');
    });

    it('POST /api/respond/:rideId → should reject without token', async () => {
      const res = await request(app)
        .post('/api/respond/507f1f77bcf86cd799439012')
        .send({ accept: true, driverId: '507f1f77bcf86cd799439011' });

      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Authentication required');
    });
  });

  // ═══════════════════════════════════════════
  // Module 4: Ride Booking (RabbitMQ Flow)
  // ═══════════════════════════════════════════
  describe('Module 4 — Ride Booking', () => {
    it('POST /api/book-ride → should queue ride and return async acknowledgment', async () => {
      const res = await request(app)
        .post('/api/book-ride')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          userId: '507f191e810c19729de860ea',
          seats: 2,
          pickupLocation: { lat: 40.7128, lng: -74.0060 },
          destination: { lat: 34.0522, lng: -118.2437 }
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.rideId).toBe('507f1f77bcf86cd799439012');
      expect(res.body.message).toBe('Finding closest drivers...');
    });
  });

  // ═══════════════════════════════════════════
  // Module 5: Driver Response to Ride Request
  // ═══════════════════════════════════════════
  describe('Module 5 — Driver Ride Response', () => {
    it('POST /api/respond/:rideId → should accept ride', async () => {
      const res = await request(app)
        .post('/api/respond/507f1f77bcf86cd799439012')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ accept: true, driverId: '507f1f77bcf86cd799439011' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Ride accepted and assigned to you.');
    });

    it('POST /api/respond/:rideId → should reject ride', async () => {
      const res = await request(app)
        .post('/api/respond/507f1f77bcf86cd799439012')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ accept: false, driverId: '507f1f77bcf86cd799439011' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Ride rejected.');
    });
  });

  // ═══════════════════════════════════════════
  // Module 6: Location Updates (via Auth)
  // ═══════════════════════════════════════════
  describe('Module 6 — Location Updates', () => {
    it('POST /api/update-location → should accept authenticated location update', async () => {
      const res = await request(app)
        .post('/api/update-location')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          clientId: 'driver_001',
          clientType: 'driver',
          latitude: 19.0760,
          longitude: 72.8777,
          timestamp: new Date().toISOString()
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.updated).toBe(true);
    });
  });
});
