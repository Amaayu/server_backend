import mongoose, { Schema, Document } from 'mongoose';

export interface IOtp extends Document {
  mobileNumber: string;
  otpHash: string;
  createdAt: Date;
}

const OtpSchema: Schema = new Schema({
  mobileNumber: { type: String, required: true },
  otpHash: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 300 } // 5 minutes TTL
});

export const OtpModel = mongoose.model<IOtp>('Otp', OtpSchema);
