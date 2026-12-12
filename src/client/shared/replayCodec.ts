import type { ReplaySchema } from "../../server/replay/ReplayManager";
import { DELETE, isDelete, replace } from "./patch";

/**
 * Compact binary replay container (`.f1r` / magic `"F1RP"`).
 *
 * Works identically in both Bun (via native `Bun.deflateSync` / `Bun.inflateSync`)
 * and modern browsers (via Web `CompressionStream("deflate-raw")` /
 * `DecompressionStream("deflate-raw")`) with zero external dependencies.
 *
 * Envelope (16-byte header + body):
 *   [0..3]   Magic bytes: "F1RP" (0x46 0x31 0x52 0x50)
 *   [4]      Container format version (1)
 *   [5]      Flags: bit 0 = deflate-raw compressed body
 *   [6..7]   uint16 BE: replay schemaVersion
 *   [8..11]  uint32 BE: uncompressed payload byte length
 *   [12..15] uint32 BE: CRC32 of uncompressed payload
 *   [16..]   Compressed (or raw) payload bytes
 *
 * Payload:
 *   - String table: varuint count + (varuint utf8Len + utf8Bytes)[]
 *   - Tagged value tree using string-table indices + dedicated 1-byte tags
 *     for patch markers (`DELETE` = 0x09, `replace(v)` = 0x0A).
 */

export const F1R_MAGIC = new Uint8Array([0x46, 0x31, 0x52, 0x50]); // "F1RP"
export const F1R_CONTAINER_VERSION = 1;
export const F1R_HEADER_SIZE = 16;
const FLAG_DEFLATE_RAW = 0x01;

const TAG_NULL = 0x00;
const TAG_FALSE = 0x01;
const TAG_TRUE = 0x02;
const TAG_UNDEFINED = 0x03;
const TAG_INT = 0x04;
const TAG_FLOAT64 = 0x05;
const TAG_STRING = 0x06;
const TAG_ARRAY = 0x07;
const TAG_OBJECT = 0x08;
const TAG_DELETE = 0x09;
const TAG_REPLACE = 0x0a;

const REPLACE_KEY = "\u0000replace";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface F1rHeaderInfo {
	containerVersion: number;
	compressed: boolean;
	schemaVersion: number;
	payloadBytes: number;
	crc32: number;
}

// ── IEEE CRC32 ────────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let i = 0; i < 256; i++) {
		let c = i;
		for (let k = 0; k < 8; k++) {
			c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		}
		table[i] = c >>> 0;
	}
	return table;
})();

export function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i++) {
		const idx = (crc ^ (bytes[i] ?? 0)) & 0xff;
		crc = (CRC_TABLE[idx] ?? 0) ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

// ── Byte Writer / Reader ──────────────────────────────────────────────────────

class ByteWriter {
	private buf: Uint8Array;
	private view: DataView;
	private pos = 0;

	constructor(initialCapacity = 4096) {
		this.buf = new Uint8Array(initialCapacity);
		this.view = new DataView(this.buf.buffer);
	}

	private ensure(extra: number): void {
		const needed = this.pos + extra;
		if (needed <= this.buf.length) return;
		let nextSize = this.buf.length * 2;
		while (nextSize < needed) nextSize *= 2;
		const next = new Uint8Array(nextSize);
		next.set(this.buf.subarray(0, this.pos));
		this.buf = next;
		this.view = new DataView(this.buf.buffer);
	}

	writeU8(v: number): void {
		this.ensure(1);
		this.buf[this.pos++] = v & 0xff;
	}

	writeU16BE(v: number): void {
		this.ensure(2);
		this.view.setUint16(this.pos, v, false);
		this.pos += 2;
	}

	writeU32BE(v: number): void {
		this.ensure(4);
		this.view.setUint32(this.pos, v >>> 0, false);
		this.pos += 4;
	}

	writeF64BE(v: number): void {
		this.ensure(8);
		this.view.setFloat64(this.pos, v, false);
		this.pos += 8;
	}

	writeBytes(bytes: Uint8Array): void {
		this.ensure(bytes.length);
		this.buf.set(bytes, this.pos);
		this.pos += bytes.length;
	}

	writeVarUint(v: number): void {
		let n = v >>> 0;
		while (n >= 0x80) {
			this.writeU8((n & 0x7f) | 0x80);
			n >>>= 7;
		}
		this.writeU8(n);
	}

	writeVarIntZigZag(v: number): void {
		const zz = ((v << 1) ^ (v >> 31)) >>> 0;
		this.writeVarUint(zz);
	}

	finish(): Uint8Array {
		return this.buf.slice(0, this.pos);
	}
}

class ByteReader {
	private view: DataView;
	private pos = 0;

	constructor(private buf: Uint8Array) {
		this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	}

	private assertRemaining(n: number): void {
		if (this.pos + n > this.buf.length) {
			throw new Error("Unexpected end of .f1r binary replay");
		}
	}

	readU8(): number {
		this.assertRemaining(1);
		return this.buf[this.pos++] ?? 0;
	}

	readF64BE(): number {
		this.assertRemaining(8);
		const v = this.view.getFloat64(this.pos, false);
		this.pos += 8;
		return v;
	}

	readBytes(n: number): Uint8Array {
		this.assertRemaining(n);
		const slice = this.buf.subarray(this.pos, this.pos + n);
		this.pos += n;
		return slice;
	}

	readVarUint(): number {
		let result = 0;
		let shift = 0;
		while (true) {
			const b = this.readU8();
			result |= (b & 0x7f) << shift;
			if ((b & 0x80) === 0) return result >>> 0;
			shift += 7;
			if (shift > 35) throw new Error("Varint overflow in .f1r stream");
		}
	}

	readVarIntZigZag(): number {
		const zz = this.readVarUint();
		return (zz >>> 1) ^ -(zz & 1);
	}
}

// ── Raw Deflate Compression (Bun native or Web Streams) ───────────────────────

async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
	if (typeof Bun !== "undefined" && typeof Bun.deflateSync === "function") {
		return new Uint8Array(Bun.deflateSync(new Uint8Array(input)));
	}
	if (typeof CompressionStream !== "undefined") {
		const cs = new CompressionStream("deflate-raw");
		const copy = new Uint8Array(input);
		const stream = new Blob([copy]).stream().pipeThrough(cs);
		return new Uint8Array(await new Response(stream).arrayBuffer());
	}
	return input;
}

async function inflateRaw(input: Uint8Array): Promise<Uint8Array> {
	if (typeof Bun !== "undefined" && typeof Bun.inflateSync === "function") {
		return new Uint8Array(Bun.inflateSync(new Uint8Array(input)));
	}
	if (typeof DecompressionStream !== "undefined") {
		const ds = new DecompressionStream("deflate-raw");
		const copy = new Uint8Array(input);
		const stream = new Blob([copy]).stream().pipeThrough(ds);
		return new Uint8Array(await new Response(stream).arrayBuffer());
	}
	throw new Error("DecompressionStream('deflate-raw') is unavailable");
}

// ── String Table & Value Tree Codec ───────────────────────────────────────────

function isPlainObject(v: unknown): v is Record<string, unknown> {
	if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
	const proto = Object.getPrototypeOf(v);
	return proto === Object.prototype || proto === null;
}

function collectStrings(
	val: unknown,
	strMap: Map<string, number>,
	strings: string[],
): void {
	if (val === null || val === undefined || isDelete(val)) return;
	if (typeof val === "string") {
		if (!strMap.has(val)) {
			strMap.set(val, strings.length);
			strings.push(val);
		}
		return;
	}
	if (Array.isArray(val)) {
		for (const item of val) collectStrings(item, strMap, strings);
		return;
	}
	if (isPlainObject(val)) {
		if (REPLACE_KEY in val) {
			collectStrings(val[REPLACE_KEY], strMap, strings);
			return;
		}
		for (const [k, v] of Object.entries(val)) {
			if (v === undefined) continue;
			if (!strMap.has(k)) {
				strMap.set(k, strings.length);
				strings.push(k);
			}
			collectStrings(v, strMap, strings);
		}
	}
}

function writeValue(
	w: ByteWriter,
	val: unknown,
	strMap: Map<string, number>,
): void {
	if (val === null) {
		w.writeU8(TAG_NULL);
		return;
	}
	if (val === undefined) {
		w.writeU8(TAG_UNDEFINED);
		return;
	}
	if (val === false) {
		w.writeU8(TAG_FALSE);
		return;
	}
	if (val === true) {
		w.writeU8(TAG_TRUE);
		return;
	}
	if (isDelete(val)) {
		w.writeU8(TAG_DELETE);
		return;
	}
	if (typeof val === "number") {
		if (
			Number.isInteger(val) &&
			val >= -2147483648 &&
			val <= 2147483647 &&
			!Object.is(val, -0)
		) {
			w.writeU8(TAG_INT);
			w.writeVarIntZigZag(val);
		} else {
			w.writeU8(TAG_FLOAT64);
			w.writeF64BE(val);
		}
		return;
	}
	if (typeof val === "string") {
		w.writeU8(TAG_STRING);
		w.writeVarUint(strMap.get(val) ?? 0);
		return;
	}
	if (Array.isArray(val)) {
		w.writeU8(TAG_ARRAY);
		w.writeVarUint(val.length);
		for (const item of val) writeValue(w, item, strMap);
		return;
	}
	if (isPlainObject(val)) {
		if (REPLACE_KEY in val) {
			w.writeU8(TAG_REPLACE);
			writeValue(w, val[REPLACE_KEY], strMap);
			return;
		}
		const entries = Object.entries(val).filter(([, v]) => v !== undefined);
		w.writeU8(TAG_OBJECT);
		w.writeVarUint(entries.length);
		for (const [k, v] of entries) {
			w.writeVarUint(strMap.get(k) ?? 0);
			writeValue(w, v, strMap);
		}
		return;
	}
	w.writeU8(TAG_NULL);
}

function readValue(r: ByteReader, strings: string[]): unknown {
	const tag = r.readU8();
	switch (tag) {
		case TAG_NULL:
			return null;
		case TAG_FALSE:
			return false;
		case TAG_TRUE:
			return true;
		case TAG_UNDEFINED:
			return undefined;
		case TAG_INT:
			return r.readVarIntZigZag();
		case TAG_FLOAT64:
			return r.readF64BE();
		case TAG_STRING: {
			const idx = r.readVarUint();
			if (idx >= strings.length)
				throw new Error(`Invalid string index ${idx}`);
			return strings[idx];
		}
		case TAG_ARRAY: {
			const len = r.readVarUint();
			const arr = new Array<unknown>(len);
			for (let i = 0; i < len; i++) arr[i] = readValue(r, strings);
			return arr;
		}
		case TAG_OBJECT: {
			const count = r.readVarUint();
			const obj: Record<string, unknown> = {};
			for (let i = 0; i < count; i++) {
				const keyIdx = r.readVarUint();
				if (keyIdx >= strings.length)
					throw new Error(`Invalid key index ${keyIdx}`);
				const key = strings[keyIdx] ?? "";
				obj[key] = readValue(r, strings);
			}
			return obj;
		}
		case TAG_DELETE:
			return DELETE;
		case TAG_REPLACE:
			return replace(readValue(r, strings));
		default:
			throw new Error(`Unknown .f1r value tag: 0x${tag.toString(16)}`);
	}
}

// ── Public API ────────────────────────────────────────────────────────────────

export function isF1rBinary(bytes: Uint8Array): boolean {
	return (
		bytes.length >= F1R_HEADER_SIZE &&
		bytes[0] === F1R_MAGIC[0] &&
		bytes[1] === F1R_MAGIC[1] &&
		bytes[2] === F1R_MAGIC[2] &&
		bytes[3] === F1R_MAGIC[3]
	);
}

export function inspectF1rHeader(bytes: Uint8Array): F1rHeaderInfo {
	if (!isF1rBinary(bytes)) {
		throw new Error("Invalid .f1r file: missing F1RP magic header");
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const containerVersion = bytes[4] ?? 0;
	const flags = bytes[5] ?? 0;
	const schemaVersion = view.getUint16(6, false);
	const payloadBytes = view.getUint32(8, false);
	const checksum = view.getUint32(12, false);
	return {
		containerVersion,
		compressed: (flags & FLAG_DEFLATE_RAW) !== 0,
		schemaVersion,
		payloadBytes,
		crc32: checksum,
	};
}

/** Encode a ReplaySchema into a compressed `.f1r` binary Uint8Array. */
export async function encodeReplayBinary(
	schema: ReplaySchema,
): Promise<Uint8Array> {
	const strMap = new Map<string, number>();
	const strings: string[] = [];
	collectStrings(schema, strMap, strings);

	const pw = new ByteWriter(4096);
	pw.writeVarUint(strings.length);
	for (const s of strings) {
		const utf8 = textEncoder.encode(s);
		pw.writeVarUint(utf8.length);
		pw.writeBytes(utf8);
	}
	writeValue(pw, schema, strMap);
	const rawPayload = pw.finish();

	const checksum = crc32(rawPayload);
	const compressed = await deflateRaw(rawPayload);
	const useCompressed = compressed.length < rawPayload.length;
	const body = useCompressed ? compressed : rawPayload;

	const out = new Uint8Array(F1R_HEADER_SIZE + body.length);
	const view = new DataView(out.buffer);
	out.set(F1R_MAGIC, 0);
	out[4] = F1R_CONTAINER_VERSION;
	out[5] = useCompressed ? FLAG_DEFLATE_RAW : 0x00;
	view.setUint16(6, schema.schemaVersion ?? 2, false);
	view.setUint32(8, rawPayload.length, false);
	view.setUint32(12, checksum, false);
	out.set(body, F1R_HEADER_SIZE);
	return out;
}

/** Decode and verify a `.f1r` binary Uint8Array back into a ReplaySchema. */
export async function decodeReplayBinary(
	bytes: Uint8Array,
): Promise<ReplaySchema> {
	const hdr = inspectF1rHeader(bytes);
	if (hdr.containerVersion !== F1R_CONTAINER_VERSION) {
		throw new Error(
			`Unsupported .f1r container version: ${hdr.containerVersion}`,
		);
	}
	const body = bytes.subarray(F1R_HEADER_SIZE);
	const payload = hdr.compressed ? await inflateRaw(body) : body;

	if (payload.length !== hdr.payloadBytes) {
		throw new Error(
			`Corrupt .f1r payload length (expected ${hdr.payloadBytes}, got ${payload.length})`,
		);
	}
	if (crc32(payload) !== hdr.crc32) {
		throw new Error("Corrupt .f1r file: CRC32 checksum mismatch");
	}

	const r = new ByteReader(payload);
	const strCount = r.readVarUint();
	const strings = new Array<string>(strCount);
	for (let i = 0; i < strCount; i++) {
		const len = r.readVarUint();
		strings[i] = textDecoder.decode(r.readBytes(len));
	}
	const decoded = readValue(r, strings);
	if (!isPlainObject(decoded)) {
		throw new Error("Invalid .f1r root payload: expected object");
	}
	return decoded as unknown as ReplaySchema;
}

/**
 * Decode either a binary `.f1r` file or a legacy `.replay.json` file
 * automatically based on the `"F1RP"` magic header.
 */
export async function decodeReplayAuto(
	input: Uint8Array | ArrayBuffer,
): Promise<{ schema: ReplaySchema; format: "f1r" | "json"; byteSize: number }> {
	const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
	if (isF1rBinary(bytes)) {
		return {
			schema: await decodeReplayBinary(bytes),
			format: "f1r",
			byteSize: bytes.length,
		};
	}
	const text = textDecoder.decode(bytes);
	return {
		schema: JSON.parse(text) as ReplaySchema,
		format: "json",
		byteSize: bytes.length,
	};
}
