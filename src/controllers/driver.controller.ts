import { Request, Response, NextFunction } from 'express';
import * as authService from '../services/auth.service';

export const registerDriver = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { username, email, mobileNumber, vehicleDetails } = req.body;
    // OTP flow initiates here. For driver, we may also need to store vehicle details initially.
    // Simplifying: we'll assume the driver verifies OTP via the same endpoint or a driver-specific one.
    // If standard user verification works, we would need to know it's a driver to create a Driver record instead.
    // For this prompt's scope, we just mock the request per instructions:
    await authService.registerDriverOtp(username, email, mobileNumber, vehicleDetails);
    
    res.json({ success: true, message: "OTP sent" });
  } catch (error) {
    next(error);
  }
};

export const getDriverPermissions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.json({
      permissions: [
        { type: "LOCATION", reason: "Required for real-time tracking and navigation" },
        { type: "NOTIFICATIONS", reason: "Required to receive new ride requests instantly" },
        { type: "AUDIO", reason: "Required for voice-guided navigation during rides" }
      ]
    });
  } catch (error) {
    next(error);
  }
};
