import { Request, Response, NextFunction } from 'express';

export const errorHandler = (err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled Error:', err);
  
  // Do not expose stack traces
  res.status(500).json({
    success: false,
    message: 'Internal Server Error'
  });
};
