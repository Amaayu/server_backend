import { z } from 'zod';

export const registerUserSchema = z.object({
  body: z.object({
    username: z.string().min(2).max(50),
    email: z.string().email("Invalid email format"),
    mobileNumber: z.string().regex(/^\d{10,15}$/, "Invalid mobile number format")
  })
});

export const verifyOtpSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email format"),
    otp: z.string().length(6, "OTP must be 6 digits")
  })
});
