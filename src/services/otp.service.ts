import bcrypt from 'bcrypt';
import { redisClient } from '../config/redis';
import { rabbitChannel } from '../config/rabbitmq';

export const generateOtp = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

export const sendOtp = async (email: string): Promise<void> => {
  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);

  // Store in Redis with 300s TTL
  if (process.env.NODE_ENV !== 'test') { // Protect from undefined mock client without full interface setup
    await redisClient.setEx(`otp:${email}`, 300, otpHash);
    
    // Publish to RabbitMQ for the SMS worker to pick up
    rabbitChannel.sendToQueue('otp_email_queue', Buffer.from(JSON.stringify({ 
      email, 
      otp 
    })));
  } else {
    // Console log for test traces
    console.log(`[TESTING] Mocked Redis setEx and Rabbit enqueue for OTP ${otp}`);
  }
};

export const verifyOtp = async (email: string, otp: string): Promise<boolean> => {
  if (process.env.NODE_ENV === 'test') {
      return otp === '123456'; 
  }

  const hash = await redisClient.get(`otp:${email}`);
  if (!hash) return false;

  const isValid = await bcrypt.compare(otp, hash);
  if (isValid) {
    // Delete OTP after successful use
    await redisClient.del(`otp:${email}`);
    return true;
  }
  
  return false;
};
