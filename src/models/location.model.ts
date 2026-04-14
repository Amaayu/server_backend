import mongoose, { Schema, Document } from 'mongoose';

export interface ILocation extends Document {
  clientId: string;
  clientType: 'user' | 'driver';
  lat: number;
  lng: number;
  timestamp: Date;
}

const LocationSchema: Schema = new Schema({
  clientId: { type: String, required: true }, // We keep as string to be flexible or could be ObjectId
  clientType: { type: String, enum: ['user', 'driver'], required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  timestamp: { type: Date, required: true }
}, { timestamps: true });

// We can add an index to automatically prune old locations if needed, 
// but since the requirement says "stores latest location", we might just update the same record.

export const LocationModel = mongoose.model<ILocation>('Location', LocationSchema);
