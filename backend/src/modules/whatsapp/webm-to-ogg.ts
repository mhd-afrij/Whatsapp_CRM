import { randomInt } from "node:crypto";

// Standard Ogg CRC-32 lookup table (polynomial 0x04c11db7, MSB-first, no reflection).
const OGG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let r = i << 24;
    for (let j = 0; j < 8; j += 1) {
      r = r & 0x80000000 ? ((r << 1) ^ 0x04c11db7) >>> 0 : (r << 1) >>> 0;
    }
    table[i] = r >>> 0;
  }
  return table;
})();

function oggCrc32(buf: Buffer): number {
  let crc = 0;
  for (let i = 0; i < buf.length; i += 1) {
    crc = (((crc << 8) >>> 0) ^ OGG_CRC_TABLE[((crc >>> 24) ^ buf[i]!) & 0xff]!) >>> 0;
  }
  return crc >>> 0;
}

function readEbmlId(buf: Buffer, offset: number): { id: number; len: number } | null {
  if (offset >= buf.length) return null;
  const first = buf[offset]!;
  if (first === 0) return null;
  let mask = 0x80;
  let len = 1;
  while (len <= 4 && (first & mask) === 0) {
    mask >>= 1;
    len += 1;
  }
  if (len > 4 || offset + len > buf.length) return null;
  let id = 0;
  for (let i = 0; i < len; i += 1) {
    id = id * 256 + buf[offset + i]!;
  }
  return { id, len };
}

function readVintSize(
  buf: Buffer,
  offset: number,
): { size: number; len: number; unknown: boolean } | null {
  if (offset >= buf.length) return null;
  const first = buf[offset]!;
  if (first === 0) return null;
  let mask = 0x80;
  let len = 1;
  while (len <= 8 && (first & mask) === 0) {
    mask >>= 1;
    len += 1;
  }
  if (len > 8 || offset + len > buf.length) return null;
  let size = first & (mask - 1);
  let allOnes = size === mask - 1;
  for (let i = 1; i < len; i += 1) {
    const b = buf[offset + i]!;
    if (b !== 0xff) allOnes = false;
    size = size * 256 + b;
  }
  return { size, len, unknown: allOnes };
}

function readUintBE(buf: Buffer, start: number, end: number): number {
  let val = 0;
  for (let i = start; i < end; i += 1) {
    val = val * 256 + buf[i]!;
  }
  return val;
}

/**
 * Computes the number of 48 kHz PCM samples represented by one Opus packet
 * using the TOC byte and frame-count code per RFC 6716 Section 3.1/3.2.
 */
function opusPacketSamples48k(packet: Buffer): number {
  if (packet.length === 0) return 960;
  const toc = packet[0]!;
  const config = (toc >> 3) & 0x1f;
  const frameCode = toc & 0x03;

  let frameSamples = 960;
  if (config < 12) {
    // SILK-only: 10, 20, 40, 60 ms
    const mod = config & 0x03;
    frameSamples = mod === 0 ? 480 : mod === 1 ? 960 : mod === 2 ? 1920 : 2880;
  } else if (config < 16) {
    // Hybrid: 10, 20 ms
    frameSamples = (config & 0x01) === 0 ? 480 : 960;
  } else {
    // CELT-only: 2.5, 5, 10, 20 ms
    const mod = config & 0x03;
    frameSamples = mod === 0 ? 120 : mod === 1 ? 240 : mod === 2 ? 480 : 960;
  }

  let frameCount = 1;
  if (frameCode === 1 || frameCode === 2) {
    frameCount = 2;
  } else if (frameCode === 3 && packet.length >= 2) {
    frameCount = packet[1]! & 0x3f;
  }
  return frameSamples * Math.max(1, frameCount);
}

function extractFramesFromBlock(buf: Buffer, start: number, end: number): Buffer[] {
  const sizeInfo = readVintSize(buf, start);
  if (!sizeInfo) return [];
  let pos = start + sizeInfo.len + 2 + 1; // trackNumber + int16 timecode + flags
  if (pos > end) return [];
  const flags = buf[start + sizeInfo.len + 2]!;
  const lacing = (flags >> 1) & 0x03;

  if (lacing === 0) {
    return pos < end ? [buf.subarray(pos, end)] : [];
  }

  if (pos >= end) return [];
  const frameCount = buf[pos]! + 1;
  pos += 1;

  if (lacing === 2) {
    // Fixed-size lacing
    const remaining = end - pos;
    const frameLen = Math.floor(remaining / frameCount);
    if (frameLen <= 0) return [];
    const frames: Buffer[] = [];
    for (let i = 0; i < frameCount; i += 1) {
      frames.push(buf.subarray(pos + i * frameLen, pos + (i + 1) * frameLen));
    }
    return frames;
  }

  const lengths: number[] = [];
  if (lacing === 1) {
    // Xiph lacing
    for (let i = 0; i < frameCount - 1 && pos < end; i += 1) {
      let len = 0;
      while (pos < end) {
        const b = buf[pos]!;
        pos += 1;
        len += b;
        if (b < 255) break;
      }
      lengths.push(len);
    }
  } else if (lacing === 3) {
    // EBML lacing
    const firstSize = readVintSize(buf, pos);
    if (!firstSize) return [];
    let prev = firstSize.size;
    lengths.push(prev);
    pos += firstSize.len;
    for (let i = 1; i < frameCount - 1 && pos < end; i += 1) {
      const deltaInfo = readVintSize(buf, pos);
      if (!deltaInfo) break;
      const bias = (1 << (7 * deltaInfo.len - 1)) - 1;
      prev += deltaInfo.size - bias;
      lengths.push(prev);
      pos += deltaInfo.len;
    }
  }

  const frames: Buffer[] = [];
  for (const len of lengths) {
    if (pos + len > end) break;
    frames.push(buf.subarray(pos, pos + len));
    pos += len;
  }
  if (pos < end) {
    frames.push(buf.subarray(pos, end));
  }
  return frames;
}

function buildOggPage(params: {
  serial: number;
  sequence: number;
  headerType: number;
  granulePosition: bigint;
  packets: Buffer[];
}): Buffer {
  const lacingValues: number[] = [];
  let payloadLen = 0;
  for (const pkt of params.packets) {
    payloadLen += pkt.length;
    let rem = pkt.length;
    while (rem >= 255) {
      lacingValues.push(255);
      rem -= 255;
    }
    lacingValues.push(rem);
  }

  const headerLen = 27 + lacingValues.length;
  const page = Buffer.allocUnsafe(headerLen + payloadLen);
  page.write("OggS", 0, "ascii");
  page[4] = 0; // stream structure version
  page[5] = params.headerType;
  page.writeBigInt64LE(params.granulePosition, 6);
  page.writeUInt32LE(params.serial >>> 0, 14);
  page.writeUInt32LE(params.sequence >>> 0, 18);
  page.writeUInt32LE(0, 22); // CRC placeholder
  page[26] = lacingValues.length;
  for (let i = 0; i < lacingValues.length; i += 1) {
    page[27 + i] = lacingValues[i]!;
  }

  let offset = headerLen;
  for (const pkt of params.packets) {
    pkt.copy(page, offset);
    offset += pkt.length;
  }

  page.writeUInt32LE(oggCrc32(page), 22);
  return page;
}

/**
 * Remuxes a WebM/Matroska Opus audio buffer (such as Chrome MediaRecorder output)
 * into a standard RFC 7845 Ogg Opus stream without re-encoding.
 * Returns null if the buffer is not a valid WebM/Opus stream.
 */
export function webmToOggOpus(input: Buffer): Buffer | null {
  if (
    input.length < 16 ||
    input[0] !== 0x1a ||
    input[1] !== 0x45 ||
    input[2] !== 0xdf ||
    input[3] !== 0xa3
  ) {
    return null;
  }

  let channels = 1;
  let preSkip = 312;
  let isOpus = false;
  const opusPackets: Buffer[] = [];

  const parseContainer = (start: number, end: number): void => {
    let pos = start;
    while (pos < end) {
      const idInfo = readEbmlId(input, pos);
      if (!idInfo) break;
      const sizeInfo = readVintSize(input, pos + idInfo.len);
      if (!sizeInfo) break;

      const dataStart = pos + idInfo.len + sizeInfo.len;
      const dataEnd = sizeInfo.unknown
        ? end
        : Math.min(end, dataStart + sizeInfo.size);
      if (dataEnd < dataStart) break;

      switch (idInfo.id) {
        case 0x18538067: // Segment
        case 0x1654ae6b: // Tracks
        case 0xae: // TrackEntry
        case 0xe1: // Audio
        case 0x1f43b675: // Cluster
        case 0xa0: // BlockGroup
          parseContainer(dataStart, dataEnd);
          break;
        case 0x86: {
          // CodecID
          const codec = input.subarray(dataStart, dataEnd).toString("ascii");
          if (codec === "A_OPUS") isOpus = true;
          break;
        }
        case 0x9f: {
          // Channels
          const ch = readUintBE(input, dataStart, dataEnd);
          if (ch >= 1 && ch <= 8) channels = ch;
          break;
        }
        case 0x56aa: {
          // CodecDelay (nanoseconds -> 48kHz samples)
          const ns = readUintBE(input, dataStart, dataEnd);
          if (ns > 0) preSkip = Math.round((ns * 48000) / 1_000_000_000);
          break;
        }
        case 0xa1: // Block
        case 0xa3: {
          // SimpleBlock
          const frames = extractFramesFromBlock(input, dataStart, dataEnd);
          for (const f of frames) {
            if (f.length > 0) opusPackets.push(f);
          }
          break;
        }
        default:
          break;
      }

      pos = dataEnd;
    }
  };

  parseContainer(0, input.length);

  if (!isOpus || opusPackets.length === 0) {
    return null;
  }

  const serial = randomInt(1, 0x7fffffff);
  const pages: Buffer[] = [];

  // Page 0: OpusHead (BOS)
  const opusHead = Buffer.allocUnsafe(19);
  opusHead.write("OpusHead", 0, "ascii");
  opusHead[8] = 1; // version
  opusHead[9] = channels;
  opusHead.writeUInt16LE(preSkip, 10);
  opusHead.writeUInt32LE(48000, 12);
  opusHead.writeInt16LE(0, 16); // output gain
  opusHead[18] = 0; // channel mapping family
  pages.push(
    buildOggPage({
      serial,
      sequence: 0,
      headerType: 0x02,
      granulePosition: 0n,
      packets: [opusHead],
    }),
  );

  // Page 1: OpusTags
  const vendor = "whatsapp-crm";
  const opusTags = Buffer.allocUnsafe(8 + 4 + vendor.length + 4);
  opusTags.write("OpusTags", 0, "ascii");
  opusTags.writeUInt32LE(vendor.length, 8);
  opusTags.write(vendor, 12, "ascii");
  opusTags.writeUInt32LE(0, 12 + vendor.length);
  pages.push(
    buildOggPage({
      serial,
      sequence: 1,
      headerType: 0x00,
      granulePosition: 0n,
      packets: [opusTags],
    }),
  );

  // Audio pages (group up to 25 packets per page for compact Ogg framing)
  let granule = BigInt(preSkip);
  let seq = 2;
  const BATCH = 25;
  for (let i = 0; i < opusPackets.length; i += BATCH) {
    const chunk = opusPackets.slice(i, i + BATCH);
    for (const pkt of chunk) {
      granule += BigInt(opusPacketSamples48k(pkt));
    }
    const isLast = i + BATCH >= opusPackets.length;
    pages.push(
      buildOggPage({
        serial,
        sequence: seq,
        headerType: isLast ? 0x04 : 0x00,
        granulePosition: granule,
        packets: chunk,
      }),
    );
    seq += 1;
  }

  return Buffer.concat(pages);
}
