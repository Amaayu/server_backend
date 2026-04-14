import express, { Application } from 'express';
import helmet from 'helmet';
import { corsMiddleware } from './middleware/cors.middleware';
import { globalLimiter } from './middleware/rateLimiter.middleware';
import { errorHandler } from './middleware/errorHandler.middleware';

import userRoutes from './routes/user.routes';
import driverRoutes from './routes/driver.routes';
import locationRoutes from './routes/location.routes';
import rideRoutes from './routes/ride.routes';

const app: Application = express();

// Trust Nginx proxy for real client IP and Rate Limiting
app.set('trust proxy', 1);

// Security and Parsing
app.use(helmet());
app.use(corsMiddleware);
app.use(express.json());

// Global Rate Limiting
app.use(globalLimiter);

// Routes
app.use('/api', userRoutes);
app.use('/api', driverRoutes);
app.use('/api', locationRoutes);
app.use('/api', rideRoutes);

// Error Handling (Must be last)
app.use(errorHandler);

export default app;
