/** Reads the few things the page needs out of Unity's serialized files (format 22, no type information): object list, pictures, picture rectangles, a font. */

export const TEXTURE = 28;
export const FONT = 128;
export const SPRITE = 213;

/** A picture kept in another file. */

const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const text = (b) => new TextDecoder().decode(b);
const pad = (n) => (n + 3) & ~3;

/** How many bytes of the file have to be there before `entries` can read it. */
export function headSize(b) {
  const v = view(b);
  if (v.getUint32(8) !== 22)
    throw new Error(`file format ${v.getUint32(8)} is not known`);
  const size = v.getUint32(20) + 48;
  if (size > 32 << 20) throw new Error("the file's list is too long");
  return size;
}

export function entries(b) {
  const v = view(b);
  if (v.getUint8(16)) throw new Error("byte order is not known");
  const start = Number(v.getBigUint64(32));
  let p = 48;
  while (v.getUint8(p++)); // the engine's version, up to a zero
  p += 4; // platform
  if (v.getUint8(p++)) throw new Error("type information is not expected");
  const types = [];
  for (let n = v.getUint32(p, true), i = ((p += 4), 0); i < n; i++) {
    const type = v.getInt32(p, true);
    types.push(type);
    p += 7 + 16 + (type === 114 ? 16 : 0);
  }
  const list = [];
  const n = v.getUint32(p, true);
  p += 4;
  for (let i = 0; i < n; i++) {
    p = pad(p);
    list.push({
      id: Number(v.getBigInt64(p, true)),
      at: start + Number(v.getBigUint64(p + 8, true)),
      size: v.getUint32(p + 16, true),
      type: types[v.getUint32(p + 20, true)] ?? -1,
    });
    p += 24;
  }
  return list;
}

/** Name of an object whose first field is its name. */
export function nameOf(b) {
  const n = view(b).getUint32(0, true);
  if (n > 200 || n + 4 > b.length) throw new Error("not a name");
  return text(b.subarray(4, 4 + n));
}

export function rect(b) {
  const v = view(b);
  const name = nameOf(b);
  let p = pad(4 + v.getUint32(0, true));
  const [x, y, w, h] = [0, 4, 8, 12].map((i) => v.getFloat32(p + i, true));
  p += 16 + 8 + 16 + 4 + 8 + 4 + 4 + 24; // rectangle, offset, border, scale, pivot, extrude, polygon, key
  const tags = v.getUint32(p, true);
  if (tags > 16) throw new Error("not a picture rectangle");
  p += 4;
  for (let i = 0; i < tags; i++) p = pad(p + 4 + v.getUint32(p, true));
  p += 12; // sprite atlas
  if (!(w > 0 && h > 0 && w <= 4096 && h <= 4096 && x >= 0 && y >= 0))
    throw new Error("not a picture rectangle");
  return {
    name,
    x,
    y,
    w,
    h,
    file: v.getInt32(p, true),
    picture: Number(v.getBigInt64(p + 4, true)),
  };
}

function shape(b) {
  const v = view(b);
  const p = pad(4 + v.getUint32(0, true)) + 4;
  const width = v.getUint32(p, true);
  const height = v.getUint32(p + 4, true);
  const format = v.getUint32(p + 16, true);
  if (
    width < 1 ||
    height < 1 ||
    width > 8192 ||
    height > 8192 ||
    (format !== 3 && format !== 4)
  )
    throw new Error("this kind of picture is not known");
  return { width, height, channels: format };
}

export function toPicture(width, height, channels, pixels) {
  const count = width * height;
  if (pixels.length < count * channels)
    throw new Error("the picture is cut short");
  const rgba = new Uint8ClampedArray(count * 4);
  if (channels === 4) rgba.set(pixels.subarray(0, count * 4));
  else
    for (let i = 0, j = 0; i < count * 3; i += 3, j += 4) {
      rgba[j] = pixels[i];
      rgba[j + 1] = pixels[i + 1];
      rgba[j + 2] = pixels[i + 2];
      rgba[j + 3] = 255;
    }
  return { width, height, rgba };
}

/** A picture stored in its own object: the pixels come last, before 16 bytes that would name another file. */
export function picture(b) {
  const { width, height, channels } = shape(b);
  const need = width * height * channels;
  if (b.length < need + 100) throw new Error("the picture is somewhere else");
  return toPicture(
    width,
    height,
    channels,
    b.subarray(b.length - 16 - need, b.length - 16),
  );
}
