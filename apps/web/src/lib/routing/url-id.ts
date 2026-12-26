export type EntityUrlPrefix = 'eq' | 'qt' | 'so' | 'ts' | 'inv';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BASE64URL_22_REGEX = /^[A-Za-z0-9_-]{22}$/;
const B64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const B64_LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i += 1) {
  B64_LOOKUP[B64_ALPHABET.charCodeAt(i)] = i;
}

function uuidToBytes(uuid: string): Uint8Array | null {
  if (!UUID_REGEX.test(uuid)) return null;
  const hex = uuid.replace(/-/g, '').toLowerCase();
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToUuid(bytes: Uint8Array): string {
  const hex: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    hex.push(bytes[i].toString(16).padStart(2, '0'));
  }
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

function encodeBytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    out += B64_ALPHABET[b0 >> 2];
    out += B64_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)];
    if (hasB1) {
      out += B64_ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)];
    }
    if (hasB2) {
      out += B64_ALPHABET[b2 & 0x3f];
    }
  }
  return out;
}

function decodeBase64UrlTo16Bytes(body: string): Uint8Array | null {
  if (!BASE64URL_22_REGEX.test(body)) return null;
  const out = new Uint8Array(16);
  let byteIdx = 0;

  for (let i = 0; i < body.length; i += 4) {
    const c0 = B64_LOOKUP[body.charCodeAt(i)];
    const c1 = B64_LOOKUP[body.charCodeAt(i + 1)];
    const c2 = i + 2 < body.length ? B64_LOOKUP[body.charCodeAt(i + 2)] : -1;
    const c3 = i + 3 < body.length ? B64_LOOKUP[body.charCodeAt(i + 3)] : -1;
    if (c0 < 0 || c1 < 0) return null;

    out[byteIdx++] = (c0 << 2) | (c1 >> 4);
    if (c2 >= 0 && byteIdx < 16) {
      out[byteIdx++] = ((c1 & 0x0f) << 4) | (c2 >> 2);
    }
    if (c3 >= 0 && byteIdx < 16) {
      out[byteIdx++] = ((c2 & 0x03) << 6) | c3;
    }
  }

  return byteIdx === 16 ? out : null;
}

/**
 * Encodes an immutable UUID v4 into a compact, non-enumerable prefixed Base64Url token.
 * Example: encodeEntityUrlId('qt', '8f3a1c2d-...') -> 'qt_jzocLZlOTBGn6C6R8LPBFA'
 */
export function encodeEntityUrlId(
  prefix: EntityUrlPrefix,
  uuid: string,
): string {
  const bytes = uuidToBytes(uuid);
  if (!bytes) {
    throw new Error(`Invalid UUID for ${prefix} URL token: ${uuid}`);
  }
  return `${prefix}_${encodeBytesToBase64Url(bytes)}`;
}

/**
 * Strictly decodes a prefixed Base64Url token back into its canonical lowercase UUID.
 * Rejects sequential integers, wrong prefixes, non-canonical bit padding, and malformed input.
 */
export function decodeEntityUrlId(
  expectedPrefix: EntityUrlPrefix,
  rawToken: string | undefined | null,
): string | null {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const expectedStart = `${expectedPrefix}_`;
  if (!rawToken.startsWith(expectedStart)) return null;

  const body = rawToken.slice(expectedStart.length);
  const bytes = decodeBase64UrlTo16Bytes(body);
  if (!bytes) return null;

  const uuid = bytesToUuid(bytes);
  // Canonical round-trip check prevents bit-padding malleability
  if (encodeEntityUrlId(expectedPrefix, uuid) !== rawToken) {
    return null;
  }
  return uuid;
}
