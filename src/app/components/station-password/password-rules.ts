export const PASSWORD_MIN_LENGTH = 16;
export const PASSWORD_MAX_LENGTH = 20;

/** Latin letters and digits without the look-alikes 0 O 1 l I. */
export const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const ALLOWED = new RegExp(`^[A-Za-z0-9]{${PASSWORD_MIN_LENGTH},${PASSWORD_MAX_LENGTH}}$`);
// A charge point may take a hex-only password for an encoded key.
const NOT_HEX = /[g-z]/i;

/** The rules evsys-back checks in entity.ValidateStationPassword. */
export function isValidStationPassword(password: string): boolean {
  return ALLOWED.test(password) && NOT_HEX.test(password);
}

/** A random password of the maximum length with a digit and a letter outside a-f. */
export function generateStationPassword(): string {
  // Redrawing the whole password keeps every acceptable one equally likely.
  for (;;) {
    const password = randomString(PASSWORD_MAX_LENGTH);
    if (/[0-9]/.test(password) && isValidStationPassword(password)) return password;
  }
}

function randomString(length: number): string {
  // Bytes past the last full multiple of the alphabet are dropped: taking
  // them modulo its size would favour the first characters.
  const limit = 256 - (256 % PASSWORD_ALPHABET.length);
  const bytes = new Uint8Array(length * 2);
  let result = '';
  while (result.length < length) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < limit && result.length < length) {
        result += PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length];
      }
    }
  }
  return result;
}
