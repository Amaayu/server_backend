import { z } from 'zod';

export const updateLocationSchema = z.object({
  body: z.object({
    clientId: z.string(),
    clientType: z.enum(['user', 'driver']),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    timestamp: z.string().datetime() // ISO datetime string
  })
});
