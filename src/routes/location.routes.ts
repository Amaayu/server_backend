import { Router } from 'express';
import * as locationController from '../controllers/location.controller';
import { validate } from '../middleware/validate.middleware';
import { updateLocationSchema } from '../validators/location.validator';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

// Location updates need auth and happen often.
router.post('/update-location', requireAuth, validate(updateLocationSchema), locationController.updateLocation);

export default router;
