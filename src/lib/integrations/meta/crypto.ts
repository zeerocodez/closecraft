import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

/**
 * Key derivation — DO NOT change the secret precedence and do NOT
 * introduce a fresh ENCRYPTION_KEY in production: stored Meta/WhatsApp
 * tokens were encrypted with AUTH_SECRET (or NEXTAUTH_SECRET) as the
 * fallback key, and a new ENCRYPTION_KEY would make them unreadable.
 * ENCRYPTION_KEY is honoured only if it was already the key in use.
 */
function getEncryptionKey(): Buffer {
  const secret = process.env.ENCRYPTION_KEY || process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("[MetaCrypto] ENCRYPTION_KEY or AUTH_SECRET must be set in production");
    }
    return crypto.createHash('sha256').update("dev-only-insecure-key-set-ENCRYPTION_KEY-in-production").digest();
  }
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts a sensitive string (such as an access token) using AES-256-GCM.
 *
 * Fail closed (Phase 0, 29 Dec 2026): if encryption cannot be performed
 * this throws. It must never return the plaintext for storage — a token
 * stored raw because encryption hiccuped is a silent credential leak.
 * Callers must surface the error and not persist anything.
 */
export function encryptToken(plainText: string): string {
  if (!plainText) return plainText;
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return `enc:${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypts an encrypted token string.
 *
 * Legacy plaintext values (stored before encryption existed, no 'enc:'
 * prefix) pass through unchanged so existing connections keep working.
 *
 * Fail closed: a value that claims to be encrypted ('enc:' prefix) but
 * is malformed or fails authentication throws. It must never return the
 * ciphertext as if it were a usable token — that both breaks the API
 * call confusingly and risks the ciphertext being treated as a secret
 * elsewhere. Callers should treat a throw as "credential unusable,
 * reconnect required".
 */
export function decryptToken(cipherText: string): string {
  if (!cipherText || !cipherText.startsWith('enc:')) {
    return cipherText;
  }

  const parts = cipherText.split(':');
  if (parts.length !== 4) {
    throw new Error('[MetaCrypto] Stored credential is malformed (expected enc:<iv>:<tag>:<data>); reconnect the integration.');
  }

  const [, ivHex, authTagHex, encryptedData] = parts;
  if (!/^[0-9a-f]+$/i.test(ivHex) || !/^[0-9a-f]+$/i.test(authTagHex) || !/^[0-9a-f]*$/i.test(encryptedData)) {
    throw new Error('[MetaCrypto] Stored credential is malformed (non-hex payload); reconnect the integration.');
  }

  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    throw new Error(
      `[MetaCrypto] Could not decrypt stored credential (${err instanceof Error ? err.message : 'unknown error'}); reconnect the integration.`
    );
  }
}

export const encryptCredential = encryptToken;
export const decryptCredential = decryptToken;
