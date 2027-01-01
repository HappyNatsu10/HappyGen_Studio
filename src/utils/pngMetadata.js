/**
 * pngMetadata.js
 * Pure client-side PNG metadata writer (A1111 / CivitAI / Forge compatible `parameters`
 * chunk + lossless `happygen_metadata` JSON chunk) with CRC32 signing.
 * Zero external dependencies — works on Web, PWA, Electron Desktop, and Capacitor Mobile.
 */

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Precomputed standard IEEE 802.3 CRC32 table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isPureLatin1(str) {
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) > 255) return false;
  }
  return true;
}

function encodeLatin1(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function encodeUtf8(str) {
  return new TextEncoder().encode(str);
}

function buildChunk(typeStr, dataBytes) {
  const typeBytes = encodeLatin1(typeStr);
  const length = dataBytes.length;
  const chunk = new Uint8Array(12 + length);
  const view = new DataView(chunk.buffer);

  view.setUint32(0, length, false); // big-endian length
  chunk.set(typeBytes, 4);
  chunk.set(dataBytes, 8);

  const crcInput = chunk.subarray(4, 8 + length);
  view.setUint32(8 + length, crc32(crcInput), false);
  return chunk;
}

/**
 * Create a PNG tEXt chunk (Latin-1) or iTXt chunk (UTF-8) automatically depending on text content.
 * CivitAI, A1111, Forge, and ComfyUI read both `tEXt` and uncompressed `iTXt` chunks.
 */
function buildTextChunk(keyword, value, forceUtf8 = false) {
  const keyBytes = encodeLatin1(keyword);
  const strVal = String(value ?? '');

  if (!forceUtf8 && isPureLatin1(strVal)) {
    // tEXt: keyword + 0x00 + latin1 text
    const valBytes = encodeLatin1(strVal);
    const data = new Uint8Array(keyBytes.length + 1 + valBytes.length);
    data.set(keyBytes, 0);
    data[keyBytes.length] = 0;
    data.set(valBytes, keyBytes.length + 1);
    return buildChunk('tEXt', data);
  }

  // iTXt: keyword + 0x00 + compFlag(0) + compMethod(0) + langTag("") + 0x00 + translatedKey("") + 0x00 + utf8 text
  const valBytes = encodeUtf8(strVal);
  const data = new Uint8Array(keyBytes.length + 5 + valBytes.length);
  data.set(keyBytes, 0);
  data[keyBytes.length] = 0; // null terminator for keyword
  data[keyBytes.length + 1] = 0; // compression flag = uncompressed
  data[keyBytes.length + 2] = 0; // compression method = 0
  data[keyBytes.length + 3] = 0; // empty language tag terminator
  data[keyBytes.length + 4] = 0; // empty translated keyword terminator
  data.set(valBytes, keyBytes.length + 5);
  return buildChunk('iTXt', data);
}

function isPngBytes(bytes) {
  if (!bytes || bytes.length < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

function getTextChunkKeyword(chunkData) {
  let end = 0;
  while (end < chunkData.length && chunkData[end] !== 0) end++;
  let kw = '';
  for (let i = 0; i < end; i++) kw += String.fromCharCode(chunkData[i]);
  return kw;
}

/**
 * Format generation details in standard A1111 / CivitAI / Forge PNG Info `parameters` format.
 */
export function formatGenerationParameters(image = {}) {
  const prompt = String(image.prompt || '').trim();
  const negativePrompt = String(image.negativePrompt || '').trim();

  const modelName = String(image.model || image.modelUsed || '')
    .replace(/\s*•\s*Hires\s*\([^)]*\)\s*$/i, '')
    .trim();

  const lorasList = Array.isArray(image.loras)
    ? image.loras.map((l) => (typeof l === 'string' ? l : l?.name || l?.id || '')).filter(Boolean)
    : image.lora
      ? [String(image.lora)]
      : [];

  const hires = image.hires && typeof image.hires === 'object' ? image.hires : null;
  const baseW = hires?.baseWidth || image.baseWidth || image.width;
  const baseH = hires?.baseHeight || image.baseHeight || image.height;
  const outW = image.width;
  const outH = image.height;

  const metaParts = [];
  if (image.steps !== undefined && image.steps !== null) metaParts.push(`Steps: ${image.steps}`);
  if (image.sampler) metaParts.push(`Sampler: ${image.sampler}`);
  if (image.schedule && image.schedule !== 'Automatic') metaParts.push(`Schedule type: ${image.schedule}`);
  if (image.cfg !== undefined && image.cfg !== null) metaParts.push(`CFG scale: ${image.cfg}`);
  if (image.seed !== undefined && image.seed !== null) metaParts.push(`Seed: ${image.seed}`);
  if (baseW && baseH) metaParts.push(`Size: ${baseW}x${baseH}`);
  if (modelName) metaParts.push(`Model: ${modelName}`);

  if (hires) {
    if (hires.scale) metaParts.push(`Hires upscale: ${hires.scale}`);
    if (hires.steps) metaParts.push(`Hires steps: ${hires.steps}`);
    if (hires.upscaler) metaParts.push(`Hires upscaler: ${hires.upscaler}`);
    if (hires.denoising !== undefined && hires.denoising !== null) {
      metaParts.push(`Denoising strength: ${hires.denoising}`);
    }
    if (outW && outH && (outW !== baseW || outH !== baseH)) {
      metaParts.push(`Hires resize: ${outW}x${outH}`);
    }
  }

  if (lorasList.length > 0) {
    metaParts.push(`LoRAs: "${lorasList.join(', ')}"`);
  }

  metaParts.push('Software: HappyGen Studio');

  const lines = [];
  if (prompt) lines.push(prompt);
  if (negativePrompt) lines.push(`Negative prompt: ${negativePrompt}`);
  lines.push(metaParts.join(', '));
  return lines.join('\n');
}

export function buildStructuredMetadata(image = {}) {
  const modelName = String(image.model || image.modelUsed || '')
    .replace(/\s*•\s*Hires\s*\([^)]*\)\s*$/i, '')
    .trim();
  const lorasList = Array.isArray(image.loras)
    ? image.loras.map((l) => (typeof l === 'string' ? l : l?.name || l?.id || '')).filter(Boolean)
    : image.lora
      ? [String(image.lora)]
      : [];

  return {
    software: 'HappyGen Studio',
    model: modelName || undefined,
    loras: lorasList.length > 0 ? lorasList : undefined,
    prompt: image.prompt || '',
    negativePrompt: image.negativePrompt || '',
    steps: image.steps ?? undefined,
    cfg: image.cfg ?? undefined,
    sampler: image.sampler || undefined,
    schedule: image.schedule || undefined,
    seed: image.seed ?? undefined,
    width: image.width ?? undefined,
    height: image.height ?? undefined,
    hires: image.hires || undefined,
    createdAt: image.createdAt || (image.timestamp ? new Date(image.timestamp).toISOString() : undefined),
  };
}

/**
 * Inject text chunks into raw PNG bytes directly after IHDR without re-encoding image pixels.
 */
export function injectPngTextChunks(pngBuffer, entries) {
  const src = pngBuffer instanceof Uint8Array ? pngBuffer : new Uint8Array(pngBuffer);
  if (!isPngBytes(src)) {
    throw new Error('Input buffer is not a valid PNG file.');
  }

  const replaceKeywords = new Set(entries.map((e) => e.keyword));
  const newChunks = entries.map((e) => buildTextChunk(e.keyword, e.value, !!e.forceUtf8));

  const outputParts = [src.subarray(0, 8)];
  const view = new DataView(src.buffer, src.byteOffset, src.byteLength);

  let offset = 8;
  let inserted = false;

  while (offset + 12 <= src.length) {
    const length = view.getUint32(offset, false);
    const totalChunkLen = 12 + length;
    if (offset + totalChunkLen > src.length) break;

    const type = String.fromCharCode(
      src[offset + 4],
      src[offset + 5],
      src[offset + 6],
      src[offset + 7]
    );

    // Skip existing chunks with the same keywords to avoid duplicates
    let skip = false;
    if (type === 'tEXt' || type === 'iTXt') {
      const kw = getTextChunkKeyword(src.subarray(offset + 8, offset + 8 + length));
      if (replaceKeywords.has(kw)) {
        skip = true;
      }
    }

    if (!skip) {
      outputParts.push(src.subarray(offset, offset + totalChunkLen));
    }

    // Insert metadata chunks right after IHDR
    if (!inserted && type === 'IHDR') {
      for (const nc of newChunks) outputParts.push(nc);
      inserted = true;
    }

    offset += totalChunkLen;
    if (type === 'IEND') break;
  }

  // Concatenate all parts into one clean Uint8Array
  let totalSize = 0;
  for (const part of outputParts) totalSize += part.length;
  const merged = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of outputParts) {
    merged.set(part, pos);
    pos += part.length;
  }
  return merged;
}

/**
 * Convert non-PNG image Blob (e.g. JPEG/WebP) to PNG Blob via Canvas so metadata can be embedded.
 */
async function convertBlobToPngBytes(blob) {
  if (typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(async (pngBlob) => {
          URL.revokeObjectURL(url);
          if (!pngBlob) return resolve(null);
          const buf = await pngBlob.arrayBuffer();
          resolve(new Uint8Array(buf));
        }, 'image/png');
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * High-level helper: takes an image URL or Blob + image generation record,
 * returns a PNG Blob with embedded `parameters`, `Software`, and `happygen_metadata` chunks.
 * Falls back gracefully to the original Blob if anything fails.
 */
export async function embedGenerationMetadataInBlob(imageSource, imageMeta = {}) {
  let blob;
  if (imageSource instanceof Blob) {
    blob = imageSource;
  } else {
    const response = await fetch(imageSource);
    blob = await response.blob();
  }

  try {
    let bytes = new Uint8Array(await blob.arrayBuffer());
    if (!isPngBytes(bytes)) {
      const converted = await convertBlobToPngBytes(blob);
      if (!converted || !isPngBytes(converted)) {
        return blob;
      }
      bytes = converted;
    }

    const parametersText = formatGenerationParameters(imageMeta);
    const structuredJson = JSON.stringify(buildStructuredMetadata(imageMeta));

    const enrichedBytes = injectPngTextChunks(bytes, [
      { keyword: 'parameters', value: parametersText },
      { keyword: 'Software', value: 'HappyGen Studio' },
      { keyword: 'happygen_metadata', value: structuredJson, forceUtf8: true },
    ]);

    return new Blob([enrichedBytes], { type: 'image/png' });
  } catch (err) {
    console.warn('[pngMetadata] Failed to embed PNG metadata, returning original blob:', err);
    return blob;
  }
}

/**
 * Read back text chunks (`tEXt` / `iTXt`) from a PNG ArrayBuffer/Uint8Array.
 */
export function extractPngTextMetadata(pngBuffer) {
  const src = pngBuffer instanceof Uint8Array ? pngBuffer : new Uint8Array(pngBuffer);
  const result = {};
  if (!isPngBytes(src)) return result;

  const view = new DataView(src.buffer, src.byteOffset, src.byteLength);
  let offset = 8;
  const utf8Decoder = new TextDecoder('utf-8');

  while (offset + 12 <= src.length) {
    const length = view.getUint32(offset, false);
    const totalChunkLen = 12 + length;
    if (offset + totalChunkLen > src.length) break;

    const type = String.fromCharCode(
      src[offset + 4],
      src[offset + 5],
      src[offset + 6],
      src[offset + 7]
    );
    const data = src.subarray(offset + 8, offset + 8 + length);

    if (type === 'tEXt') {
      let sep = 0;
      while (sep < data.length && data[sep] !== 0) sep++;
      const kw = String.fromCharCode(...data.subarray(0, sep));
      let val = '';
      for (let i = sep + 1; i < data.length; i++) val += String.fromCharCode(data[i]);
      result[kw] = val;
    } else if (type === 'iTXt') {
      let p = 0;
      while (p < data.length && data[p] !== 0) p++;
      const kw = String.fromCharCode(...data.subarray(0, p));
      const compFlag = data[p + 1];
      if (compFlag === 0) {
        // skip compFlag(1), compMethod(1), langTag + NUL, translatedKey + NUL
        let idx = p + 3;
        while (idx < data.length && data[idx] !== 0) idx++;
        idx += 1;
        while (idx < data.length && data[idx] !== 0) idx++;
        idx += 1;
        if (idx <= data.length) {
          result[kw] = utf8Decoder.decode(data.subarray(idx));
        }
      }
    }

    offset += totalChunkLen;
    if (type === 'IEND') break;
  }

  return result;
}
