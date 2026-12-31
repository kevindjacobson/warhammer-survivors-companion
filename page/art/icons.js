import { objects } from "./ranges.js";
import { TEXTURE, SPRITE, rect, picture, nameOf } from "./unity.js";
const key = (sheet, art) =>
  String(sheet).toLowerCase() +
  "/" +
  String(art)
    .replace(/\.png$/i, "")
    .toLowerCase();
export async function readIcons(url) {
  const data = await objects(url, (list) =>
    list.filter(
      (e) =>
        e.type === SPRITE ||
        (e.type === TEXTURE && e.size >= 131072 && e.size <= 525000),
    ),
  );
  const sheets = new Map(),
    icons = new Map();
  for (const { entry: e, bytes: b } of data)
    if (e.type === TEXTURE) {
      const name = nameOf(b);
      if (/^(40K|WS|AOS)_Items$/i.test(name))
        sheets.set(e.id, { name, ...picture(b) });
    }
  for (const { entry: e, bytes: b } of data)
    if (e.type === SPRITE) {
      let r;
      try {
        r = rect(b);
      } catch {
        continue;
      }
      const sheet = sheets.get(r.picture);
      if (
        !sheet ||
        r.file ||
        r.x + r.w > sheet.width ||
        r.y + r.h > sheet.height ||
        ![r.x, r.y, r.w, r.h].every(Number.isInteger)
      )
        continue;
      icons.set(key(sheet.name, r.name), { sheet, ...r });
    }
  if (!icons.size) throw Error("No item sheets");
  return icons;
}
export function iconFor(icons, item) {
  const r = icons?.get(key(item?.texture, item?.art));
  if (!r) return;
  if (!r.url) {
    const { sheet, x, y, w, h } = r;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d"),
      img = ctx.createImageData(w, h);
    for (let row = 0; row < h; row++) {
      const offset = ((y + h - 1 - row) * sheet.width + x) * 4;
      img.data.set(sheet.rgba.subarray(offset, offset + w * 4), row * w * 4);
    }
    ctx.putImageData(img, 0, 0);
    r.url = c.toDataURL();
  }
  return r.url;
}
