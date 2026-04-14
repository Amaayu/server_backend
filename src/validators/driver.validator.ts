import { z } from 'zod';

export const registerDriverSchema = z.object({
  body: z.object({
    username: z.string().min(2).max(50),
    email: z.string().email("Invalid email format"),
    mobileNumber: z.string().regex(/^\d{10,15}$/, "Invalid mobile number format"),
    vehicleDetails: z.string().min(2)
  })
});
