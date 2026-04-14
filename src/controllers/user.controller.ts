import { Request, Response, NextFunction } from 'express';
import * as authService from '../services/auth.service';
import * as otpService from '../services/otp.service';

export const registerUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { username, email, mobileNumber } = req.body;
    await authService.registerUserOtp(username, email, mobileNumber);
    res.json({ success: true, message: "OTP sent" });
  } catch (error) {
    next(error);
  }
};

export const verifyOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, otp } = req.body;
    
    const { isValid, metadata } = await otpService.verifyOtp(email, otp);
    if (!isValid) {
      res.status(400).json({ success: false, message: "Invalid or expired OTP" });
      return;
    }

    const { id, username: verifiedName, token } = await authService.verifyUserRegistration(
      email, 
      metadata?.mobileNumber, 
      metadata?.username
    );

    res.json({
      success: true,
      token,
      user: { id, username: verifiedName }
    });
  } catch (error) {
    next(error);
  }
};
