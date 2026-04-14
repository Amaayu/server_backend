import https from 'https';
import fs from 'fs';
import path from 'path';
import { Application } from 'express';

// Simulated generation or reading of certs for local development
export const createHttpsServer = async (app: Application) => {
  const certDir = path.join(__dirname, '..', '..', 'certs');
  
  if (!fs.existsSync(certDir)) {
    fs.mkdirSync(certDir, { recursive: true });
  }

  const keyPath = path.join(certDir, 'key.pem');
  const certPath = path.join(certDir, 'cert.pem');

  // WARNING: In production, do not generate these! Use real CA-signed certificates!
  // For the sake of this local dev server matching the prompt requirements precisely 
  let key, cert;
  try {
    key = fs.readFileSync(keyPath);
    cert = fs.readFileSync(certPath);
  } catch (error) {
    console.log('⚠️ Local certs not found. Generating self-signed certificates for local dev...');
    const selfsigned = require('selfsigned');
    const pems = await selfsigned.generate([{ name: 'commonName', value: 'localhost' }], { days: 365 });
    key = pems.private;
    cert = pems.cert;
    
    fs.writeFileSync(keyPath, key);
    fs.writeFileSync(certPath, cert);
  }

  return https.createServer({ key, cert }, app);
};
