import { Request, Response, NextFunction } from 'express';
import * as locationService from '../services/location.service';

export const updateLocation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { clientId, clientType, latitude, longitude, timestamp } = req.body;
    
    await locationService.updateClientLocation(
      clientId, 
      clientType, 
      latitude, 
      longitude, 
      new Date(timestamp)
    );

    res.json({ success: true, updated: true });
  } catch (error) {
    next(error);
  }
};
