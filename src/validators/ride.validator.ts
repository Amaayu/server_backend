import { z } from 'zod';

export const bookRideSchema = z.object({
  body: z.object({
    userId: z.string(),
    seats: z.number().int().positive(),
    pickupLocation: z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180)
    }),
    destination: z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180)
    })
  })
});
