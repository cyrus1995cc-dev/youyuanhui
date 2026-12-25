// The fifth field mirrors the live activity state without increasing the
// frame size: encodeMotion packs busy into bit 0 and skating into bit 1.
export type Motion = { online: number; self: { id: string; x: number; y: number }; moves: [string, number, number, boolean, boolean][] };
// Positions are bounded to 4400 world units; uint16 is sufficient. Static
// names/appearances travel separately. A moving avatar costs seven bytes.
export function encodeMotion(online: number, self: { id: string; x: number; y: number }, moves: Motion['moves']) {
  const bytes = new Uint8Array(10 + moves.length * 7), view = new DataView(bytes.buffer);
  view.setUint16(0, online); view.setUint16(2, Math.round(self.x)); view.setUint16(4, Math.round(self.y)); view.setUint16(6, Number(self.id)); view.setUint16(8, moves.length);
  for (let i = 0; i < moves.length; i++) { const [id, x, y, busy, skating] = moves[i], offset = 10 + i * 7; view.setUint16(offset, Number(id)); view.setUint16(offset + 2, Math.round(x)); view.setUint16(offset + 4, Math.round(y)); view.setUint8(offset + 6, (busy ? 1 : 0) | (skating ? 2 : 0)); }
  return bytes;
}

export function decodeMotion(bytes: Uint8Array): Motion {
  if (bytes.byteLength < 10) throw new Error('Invalid movement frame');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), count = view.getUint16(8);
  if (count > 40 || bytes.byteLength !== 10 + count * 7) throw new Error('Invalid movement frame length');
  const moves: Motion['moves'] = [];
  for (let i = 0; i < count; i++) { const at = 10 + i * 7, state = view.getUint8(at + 6); moves.push([String(view.getUint16(at)), view.getUint16(at + 2), view.getUint16(at + 4), (state & 1) !== 0, (state & 2) !== 0]); }
  return { online: view.getUint16(0), self: { id: String(view.getUint16(6)), x: view.getUint16(2), y: view.getUint16(4) }, moves };
}
