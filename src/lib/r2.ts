import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import { notifyDiscord } from '@/lib/discord';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('R2 環境変数が設定されていません');
  }
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function getBucketName(): string {
  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) throw new Error('R2_BUCKET_NAME が設定されていません');
  return bucket;
}

function getPublicUrl(): string {
  const url = process.env.R2_PUBLIC_URL;
  if (!url) throw new Error('R2_PUBLIC_URL が設定されていません');
  return url.replace(/\/$/, '');
}

export async function uploadProductImage(file: File): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type as (typeof ALLOWED_TYPES)[number])) {
    throw new Error('画像形式は JPEG、PNG、WebP のみ対応しています');
  }
  if (file.size > MAX_SIZE) {
    throw new Error('画像サイズは 5MB 以下にしてください');
  }

  const ext = EXT_MAP[file.type] ?? 'jpg';
  const key = `products/${uuidv4()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: getBucketName(),
        Key: key,
        Body: buffer,
        ContentType: file.type,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );
  } catch (err) {
    notifyDiscord({
      title: 'R2画像アップロード失敗',
      description: err instanceof Error ? err.message : String(err),
      severity: 'error',
      fields: [
        { name: 'Key', value: key, inline: true },
        { name: 'ContentType', value: file.type, inline: true },
      ],
    });
    throw err;
  }

  return `${getPublicUrl()}/${key}`;
}

export async function deleteProductImage(imageUrl: string): Promise<void> {
  const publicUrl = getPublicUrl();
  if (!imageUrl.startsWith(publicUrl)) return; // R2以外のURLは無視

  const key = imageUrl.slice(publicUrl.length + 1); // +1 for '/'
  if (!key) return;

  const client = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: getBucketName(),
      Key: key,
    })
  );
}

export async function deleteProductImages(urls: string[]): Promise<void> {
  await Promise.allSettled(urls.map((url) => deleteProductImage(url)));
}
