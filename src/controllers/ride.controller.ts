import { Request, Response, NextFunction } from 'express';
import * as matchingService from '../services/matching.service';
import * as locationService from '../services/location.service';

export const bookRide = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { userId, seats, pickupLocation, destination } = req.body;
    
    const result = await matchingService.bookRide(userId, seats, pickupLocation, destination);

    res.json({
      success: true,
      rideId: result.rideId,
      message: result.message // Now it's an async message
    });
  } catch (error: any) {
    next(error);
  }
};

export const getDrivers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const drivers = await locationService.getActiveDrivers();

    res.json({
      drivers: drivers.map(d => ({
        id: d._id,
        name: d.username,
        vehicle: d.vehicleDetails,
        location: d.lastLocation,
        status: d.isAvailable ? 'AVAILABLE' : 'BUSY'
      }))
    });
  } catch (error) {
    next(error);
  }
};

export const respondToRide = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const rideId = req.params.rideId as string;
    const { accept, driverId } = req.body;
    
    // Process acceptance
    if (accept) {
       await matchingService.assignRide(rideId, driverId);
       res.json({ success: true, message: "Ride accepted and assigned to you." });
    } else {
       res.json({ success: true, message: "Ride rejected." });
    }
  } catch (error) {
    next(error);
  }
};
