// Compact, URL-safe serialisation for objects passed between people.
export const pack = (bytes: Uint8Array | Int8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

export const unpack = (s: string) =>
  Uint8Array.from(atob(s.trim().replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0))

export const packJson = (v: unknown) => pack(new TextEncoder().encode(JSON.stringify(v)))
export const unpackJson = <T>(s: string): T => JSON.parse(new TextDecoder().decode(unpack(s)))
