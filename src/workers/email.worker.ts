import nodemailer from 'nodemailer';
import { rabbitChannel } from '../config/rabbitmq';
import { env } from '../config/env';
import { ConsumeMessage } from 'amqplib';

// Create a reusable transporter object using SMPT transport
const transporter = nodemailer.createTransport({
  service: 'gmail', // Standard integration with Gmail, you can switch to SES/SendGrid by modifying host/port
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
});

export const startEmailWorker = async () => {
  if (env.NODE_ENV === 'test') return;

  console.log('[WORKER] ✉️  Email Dispatch Service started. Consuming otp_email_queue...');

  await rabbitChannel.consume('otp_email_queue', async (msg: ConsumeMessage | null) => {
    if (msg) {
      try {
        const { email, otp } = JSON.parse(msg.content.toString());

        // Simulate SMS Dispatch to MSG91/Twilio replaced by genuine Email to SMTP
        console.log(`[WORKER] Preparing to send OTP Email to ${email} ...`);

        const mailOptions = {
          from: `"Najibabad Metro Booking" <${env.SMTP_USER}>`, // sender address
          to: email,
          subject: `Najibabad Metro Booking App OTP Verification`, // Subject line
          text: `Your verification code is: ${otp}. It will expire in 5 minutes.`, // plain text body
          html: `
                    <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 500px; border: 1px solid #eaeaea; border-radius: 10px;">
                      <h2 style="color: #333;">Welcome to Najibabad Metro Booking App</h2>
                      <p style="color: #555;">Use the following 6-digit code to complete your login or registration. Do not share this code with anyone.</p>
                      <div style="margin: 20px 0; padding: 15px; text-align: center; background-color: #f4f4f4; border-radius: 5px;">
                        <h1 style="margin: 0; letter-spacing: 5px; color: #000;">${otp}</h1>
                      </div>
                      <p style="color: #888; font-size: 12px;">This code will expire in 5 minutes.</p>
                      <hr style="border: none; border-top: 1px solid #eee; margin-top: 30px;" />
                      <p style="color: #aaa; font-size: 10px; text-align: center;">If you didn't request this, you can safely ignore this email.</p>
                    </div>
                  `,
        };

        if (env.SMTP_USER && env.SMTP_USER !== 'test@gmail.com') {
          // Actually send email if credentials are setup
          await transporter.sendMail(mailOptions);
          console.log(`[WORKER] ✅ Email strictly dispatched via SMTP to ${email}.`);
        } else {
          // Fallback to Ethereal Mail (Nodemailer's default test service)
          console.log(`[WORKER] ⚠️ Setup lacks real SMTP credentials. Using Ethereal Mail...`);
          const testAccount = await nodemailer.createTestAccount();
          const testTransporter = nodemailer.createTransport({
            host: "smtp.ethereal.email",
            port: 587,
            secure: false, // true for 465, false for other ports
            auth: {
              user: testAccount.user, // generated ethereal user
              pass: testAccount.pass, // generated ethereal password
            },
          });
          mailOptions.from = `"Ride Booking Dev" <${testAccount.user}>`;
          const info = await testTransporter.sendMail(mailOptions);
          console.log(`[WORKER] ✅ Test Email sent to ${email}.`);
          console.log(`[WORKER] 🔗 Preview URL: ${nodemailer.getTestMessageUrl(info)}`);
        }

        // Acknowledge the message so it's removed from queue
        rabbitChannel.ack(msg);
      } catch (error) {
        console.error('[WORKER] ❌ Error processing OTP Email', error);
        // Nack back to queue for a retry if SMTP fails
        rabbitChannel.nack(msg, false, true);
      }
    }
  });
};
