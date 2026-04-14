import { Router } from 'express';
import * as userController from '../controllers/user.controller';
import { validate } from '../middleware/validate.middleware';
import { registerUserSchema, verifyOtpSchema } from '../validators/user.validator';
import { authLimiter } from '../middleware/rateLimiter.middleware';

const router = Router();

router.post('/register-user', authLimiter, validate(registerUserSchema), userController.registerUser);
router.post('/verify-otp', authLimiter, validate(verifyOtpSchema), userController.verifyOtp);

export default router;
