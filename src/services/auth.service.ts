import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserModel } from '../models/user.model';
import { DriverModel } from '../models/driver.model';
import { sendOtp } from './otp.service';

export const registerUserOtp = async (username: string, email: string, mobileNumber: string): Promise<void> => {
  // We can upsert user or just send OTP and create user later.
  // We'll create or update user only after OTP verification as per common flows.
  await sendOtp(email, { username, mobileNumber });
};

export const registerDriverOtp = async (username: string, email: string, mobileNumber: string, vehicleDetails: string): Promise<void> => {
  await sendOtp(email, { username, mobileNumber });
};

export const verifyUserRegistration = async (email: string, mobileNumber?: string, username?: string): Promise<{ id: string, username: string, token: string }> => {
  let user = await UserModel.findOne({ email });
  
  if (!user) {
    user = await UserModel.create({
      username: username || 'Unknown',
      email,
      mobileNumber: mobileNumber || ''
    });
  }

  const token = jwt.sign({ id: user._id, username: user.username }, env.JWT_SECRET, { expiresIn: '7d' });
  
  return {
    id: String(user._id),
    username: user.username,
    token
  };
};
