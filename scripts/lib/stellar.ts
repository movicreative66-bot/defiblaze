/**
 * Small Stellar helpers for the whale tracker (phase W7): StrKey addresses (G…, C…, M…, B…, L…) and the few XDR
 * `ScVal` shapes found in token `transfer` events. Stellar's RPC returns event topics and values as base64 XDR.
 * Formats checked against the Stellar docs (SEP-23 StrKey; Stellar-contract.x `SCVal`, `SCAddress`) and real events
 * from Alchemy's Stellar RPC (`getEvents`).
 */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** SEP-23 version bytes (already shifted, as in the spec). */
const VERSION = { account: 6 << 3, contract: 2 << 3, muxed: 12 << 3, claimable: 1 << 3, pool: 11 << 3 } as const;

/** CRC16-XModem, the checksum StrKey uses. */
function crc16(bytes: Uint8Array): number {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

function base32(bytes: Uint8Array): string {
  let out = "";
  let bits = 0;
  let value = 0;
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function encodeStrKey(version: number, payload: Uint8Array): string {
  const data = Buffer.concat([Buffer.from([version]), Buffer.from(payload)]);
  const crc = crc16(data);
  return base32(Buffer.concat([data, Buffer.from([crc & 0xff, crc >> 8])]));
}

/** Decodes a StrKey and checks its checksum; returns the version byte and payload. */
export function decodeStrKey(key: string): { version: number; payload: Buffer } {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of key) {
    const v = BASE32.indexOf(ch);
    if (v < 0) throw new Error(`bad StrKey character in ${key}`);
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const raw = Buffer.from(out);
  const data = raw.subarray(0, raw.length - 2);
  const crc = crc16(data);
  if (raw[raw.length - 2] !== (crc & 0xff) || raw[raw.length - 1] !== crc >> 8) throw new Error(`bad StrKey checksum in ${key}`);
  return { version: data[0], payload: data.subarray(1) };
}

export interface StellarAddress {
  address: string;
  /** Contracts, claimable balances and liquidity pools: not a person's or an exchange's wallet. */
  contract: boolean;
}

export type ScValue = { type: "symbol" | "string"; value: string } | { type: "int"; value: bigint } | { type: "address"; value: StellarAddress } | { type: "map"; value: [ScValue, ScValue][] } | { type: "other" };

class Reader {
  private pos = 0;
  constructor(private readonly b: Buffer) {}
  u32(): number {
    const v = this.b.readUInt32BE(this.pos);
    this.pos += 4;
    return v;
  }
  u64(): bigint {
    const v = this.b.readBigUInt64BE(this.pos);
    this.pos += 8;
    return v;
  }
  i64(): bigint {
    const v = this.b.readBigInt64BE(this.pos);
    this.pos += 8;
    return v;
  }
  bytes(n: number): Buffer {
    const v = this.b.subarray(this.pos, this.pos + n);
    this.pos += n + ((4 - (n % 4)) % 4);
    return v;
  }
}

function readAddress(r: Reader): StellarAddress {
  const kind = r.u32();
  if (kind === 0) {
    if (r.u32() !== 0) throw new Error("unknown public key type");
    return { address: encodeStrKey(VERSION.account, r.bytes(32)), contract: false };
  }
  if (kind === 1) return { address: encodeStrKey(VERSION.contract, r.bytes(32)), contract: true };
  if (kind === 2) {
    // Muxed account (an id on top of a G… account): shown as the underlying account, the one exchanges publish.
    r.u64();
    return { address: encodeStrKey(VERSION.account, r.bytes(32)), contract: false };
  }
  if (kind === 3) {
    if (r.u32() !== 0) throw new Error("unknown claimable balance id type");
    return { address: encodeStrKey(VERSION.claimable, Buffer.concat([Buffer.from([0]), r.bytes(32)])), contract: true };
  }
  if (kind === 4) return { address: encodeStrKey(VERSION.pool, r.bytes(32)), contract: true };
  throw new Error(`unknown address type ${kind}`);
}

function readVal(r: Reader): ScValue {
  const type = r.u32();
  switch (type) {
    case 0: // bool
    case 3: // u32
    case 4: // i32
      r.u32();
      return { type: "other" };
    case 1: // void
      return { type: "other" };
    case 5: // u64
      return { type: "int", value: r.u64() };
    case 6: // i64
      return { type: "int", value: r.i64() };
    case 10: {
      // i128: hi (signed 64) then lo (unsigned 64)
      const hi = r.i64();
      const lo = r.u64();
      return { type: "int", value: (hi << 64n) + lo };
    }
    case 13: // bytes
      r.bytes(r.u32());
      return { type: "other" };
    case 14:
    case 15: {
      const s = r.bytes(r.u32()).toString("utf8");
      return { type: type === 14 ? "string" : "symbol", value: s };
    }
    case 17: {
      // map: optional (present flag), then entries
      if (r.u32() === 0) return { type: "map", value: [] };
      const n = r.u32();
      const entries: [ScValue, ScValue][] = [];
      for (let i = 0; i < n; i++) entries.push([readVal(r), readVal(r)]);
      return { type: "map", value: entries };
    }
    case 18:
      return { type: "address", value: readAddress(r) };
    default:
      throw new Error(`unsupported ScVal type ${type}`);
  }
}

export function decodeScVal(base64: string): ScValue {
  return readVal(new Reader(Buffer.from(base64, "base64")));
}

/** Base64 XDR of a symbol or string ScVal, for event topic filters. */
export function scText(kind: "symbol" | "string", s: string): string {
  const b = Buffer.alloc(8 + Math.ceil(s.length / 4) * 4);
  b.writeUInt32BE(kind === "symbol" ? 15 : 14, 0);
  b.writeUInt32BE(s.length, 4);
  b.write(s, 8);
  return b.toString("base64");
}

export interface StellarTransfer {
  from: StellarAddress;
  to: StellarAddress;
  /** In the asset's smallest unit (stroops for XLM: 1 XLM = 10^7). */
  amount: bigint;
}

/**
 * Reads a token `transfer` event: topics [symbol "transfer", from, to, asset], value either the amount (i128) or a
 * map with `amount` (and `to_muxed_id`). Returns null for anything else.
 */
export function parseTransfer(topic: string[], value: string): StellarTransfer | null {
  if (topic.length < 3) return null;
  const [name, from, to] = topic.slice(0, 3).map(decodeScVal);
  if (name.type !== "symbol" || name.value !== "transfer" || from.type !== "address" || to.type !== "address") return null;
  const v = decodeScVal(value);
  let amount: bigint | null = null;
  if (v.type === "int") amount = v.value;
  else if (v.type === "map") {
    const e = v.value.find(([k]) => k.type === "symbol" && k.value === "amount");
    if (e && e[1].type === "int") amount = e[1].value;
  }
  if (amount === null) return null;
  return { from: from.value, to: to.value, amount };
}
