import mongoose, { Schema, Document } from 'mongoose';

export interface IDriver extends Document {
  username: string;
  email: string;
  mobileNumber: string;
  vehicleDetails: string;
  isAvailable: boolean;
  lastLocation?: {
    lat: number;
    lng: number;
  };
}

const DriverSchema: Schema = new Schema({
  username: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  mobileNumber: { type: String, required: true, default: 'not_set' },
  vehicleDetails: { type: String, required: true },
  isAvailable: { type: Boolean, default: true },
  lastLocation: {
    lat: { type: Number },
    lng: { type: Number }
  }
}, { timestamps: true });

export const DriverModel = mongoose.model<IDriver>('Driver', DriverSchema);
