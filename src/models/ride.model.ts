import mongoose, { Schema, Document } from 'mongoose';
import { Coordinate } from '../types';

export interface IRide extends Document {
  userId: mongoose.Types.ObjectId;
  assignedDriverId?: mongoose.Types.ObjectId;
  seats: number;
  pickupLocation: Coordinate;
  destination: Coordinate;
  status: 'PENDING' | 'ACCEPTED' | 'COMPLETED' | 'CANCELLED';
}

const RideSchema: Schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  assignedDriverId: { type: Schema.Types.ObjectId, ref: 'Driver' },
  seats: { type: Number, required: true },
  pickupLocation: {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  destination: {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  status: { type: String, enum: ['PENDING', 'ACCEPTED', 'COMPLETED', 'CANCELLED'], default: 'PENDING' }
}, { timestamps: true });

export const RideModel = mongoose.model<IRide>('Ride', RideSchema);
