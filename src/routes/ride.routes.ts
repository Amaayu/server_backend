import { Router } from 'express';
import * as rideController from '../controllers/ride.controller';
import { validate } from '../middleware/validate.middleware';
import { bookRideSchema } from '../validators/ride.validator';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

router.post('/book-ride', requireAuth, validate(bookRideSchema), rideController.bookRide);
router.post('/respond/:rideId', requireAuth, rideController.respondToRide);
router.get('/drivers', requireAuth, rideController.getDrivers);

export default router;
