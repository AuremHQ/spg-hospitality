import { registerAs } from '@nestjs/config';

export default registerAs('storage', () => ({
  bucket: process.env.S3_BUCKET ?? '',
  region: process.env.S3_REGION ?? 'ap-south-1',
  accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
  // Payment screenshots + call recordings live in a PRIVATE bucket only.
  privateBucket: process.env.S3_PRIVATE_BUCKET ?? process.env.S3_BUCKET ?? '',
}));
