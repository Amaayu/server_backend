import { Router } from 'express';
import * as driverController from '../controllers/driver.controller';
import { validate } from '../middleware/validate.middleware';
import { registerDriverSchema } from '../validators/driver.validator';
import { authLimiter } from '../middleware/rateLimiter.middleware';

const router = Router();

router.post('/register-driver', authLimiter, validate(registerDriverSchema), driverController.registerDriver);
router.get('/driver/permissions', driverController.getDriverPermissions);

export default router;
