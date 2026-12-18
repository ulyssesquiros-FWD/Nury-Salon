'use strict';

const fs = require('fs');
const crypto = require('crypto');

const MAGIC = Buffer.from('NSB1', 'ascii'); // Nury's Salon Backup v1
const SALT_LEN = 16;
const IV_LEN = 12; // Estándar NIST SP 800-38D para AES-GCM
const TAG_LEN = 16;
const KEY_LEN = 32; // AES-256
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const MIN_KEY_LENGTH = 16;

function resolveKey(explicitKey) {
  const key = explicitKey ?? process.env.BACKUP_ENCRYPTION_KEY ?? '';
  if (typeof key !== 'string' || key.length < MIN_KEY_LENGTH) {
    throw new Error(
      `BACKUP_ENCRYPTION_KEY inválida o ausente: requiere al menos ${MIN_KEY_LENGTH} caracteres.`
    );
  }
  return key;
}

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, KEY_LEN, SCRYPT_PARAMS);
}

/**
 * Cifra un Buffer con cifrado autenticado AES-256-GCM.
 * Formato binario: [4B magic "NSB1"][16B salt][12B IV][16B authTag][ciphertext]
 * El header completo ("NSB1" + salt + IV) se autentica como AAD.
 */
function encryptBuffer(plainBuffer, explicitKey) {
  if (!Buffer.isBuffer(plainBuffer)) {
    throw new TypeError('plainBuffer debe ser un Buffer.');
  }
  const passphrase = resolveKey(explicitKey);
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const derivedKey = deriveKey(passphrase, salt);

  try {
    const aad = Buffer.concat([MAGIC, salt, iv]);
    const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv, {
      authTagLength: TAG_LEN,
    });
    cipher.setAAD(aad);
    const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return Buffer.concat([MAGIC, salt, iv, authTag, encrypted]);
  } finally {
    derivedKey.fill(0);
  }
}

/**
 * Descifra y verifica autenticidad de un Buffer AES-256-GCM generado por encryptBuffer.
 * Lanza error criptográfico si el contenido, header, IV, salt o authTag fueron alterados.
 */
function decryptBuffer(encryptedBuffer, explicitKey) {
  if (!Buffer.isBuffer(encryptedBuffer)) {
    throw new TypeError('encryptedBuffer debe ser un Buffer.');
  }
  const minLen = MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN;
  if (encryptedBuffer.length < minLen) {
    throw new Error('Archivo cifrado corrupto o truncado.');
  }
  const headerMagic = encryptedBuffer.subarray(0, MAGIC.length);
  if (!headerMagic.equals(MAGIC)) {
    throw new Error('Cabecera de respaldo inválida (se esperaba NSB1 AES-256-GCM).');
  }

  const passphrase = resolveKey(explicitKey);
  let offset = MAGIC.length;
  const salt = encryptedBuffer.subarray(offset, offset + SALT_LEN);
  offset += SALT_LEN;
  const iv = encryptedBuffer.subarray(offset, offset + IV_LEN);
  offset += IV_LEN;
  const authTag = encryptedBuffer.subarray(offset, offset + TAG_LEN);
  offset += TAG_LEN;
  const ciphertext = encryptedBuffer.subarray(offset);

  const derivedKey = deriveKey(passphrase, salt);
  try {
    const aad = Buffer.concat([headerMagic, salt, iv]);
    const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv, {
      authTagLength: TAG_LEN,
    });
    decipher.setAAD(aad);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } finally {
    derivedKey.fill(0);
  }
}

function encryptFile(inputPath, outputPath, explicitKey) {
  const plain = fs.readFileSync(inputPath);
  const encrypted = encryptBuffer(plain, explicitKey);
  fs.writeFileSync(outputPath, encrypted);
}

function decryptFile(inputPath, outputPath, explicitKey) {
  const encrypted = fs.readFileSync(inputPath);
  const plain = decryptBuffer(encrypted, explicitKey);
  fs.writeFileSync(outputPath, plain);
}

if (require.main === module) {
  const [, , command, inputPath, outputPath] = process.argv;
  if (!['encrypt', 'decrypt'].includes(command) || !inputPath || !outputPath) {
    console.error('Uso: node scripts/backup-crypto.js <encrypt|decrypt> <entrada> <salida>');
    process.exit(1);
  }
  try {
    if (command === 'encrypt') {
      encryptFile(inputPath, outputPath);
    } else {
      decryptFile(inputPath, outputPath);
    }
  } catch (err) {
    console.error(`[CRYPTO ERROR] ${err.message}`);
    process.exit(1);
  }
}

module.exports = {
  MAGIC,
  SALT_LEN,
  IV_LEN,
  TAG_LEN,
  MIN_KEY_LENGTH,
  encryptBuffer,
  decryptBuffer,
  encryptFile,
  decryptFile,
};
