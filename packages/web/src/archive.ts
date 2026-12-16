import { constants, File } from "node:buffer";
import { getHeapStatistics } from "node:v8";
import { crc32, inflateRawSync } from "node:zlib";
import { CourseInputError } from "@synapse/core";

// Allow for decoded source and assembled prompt, each potentially UTF-16.
// Apply this ceiling separately to compressed and expanded totals across
// every ZIP in one submission. This bounds inflation, not PDF processing.
const byteLimit = Math.floor(
  Math.min(
    constants.MAX_STRING_LENGTH,
    getHeapStatistics().heap_size_limit / Uint16Array.BYTES_PER_ELEMENT,
  ) / 2,
);
const invalid = "Choose a valid, unencrypted ZIP with ordinary files (stored or deflated).";
const oversized = "This ZIP selection is too large. Choose fewer files or split the archive.";

function check(ok: boolean) {
  if (!ok) throw new CourseInputError(invalid);
}

interface Budget {
  input: number;
  output: number;
  entries: number;
}

// ZIP32 only. Offsets, signatures and flag bits follow PKWARE APPNOTE
// §§4.3.7, 4.3.9, 4.3.12, 4.3.16 and 4.4. No paths go to the filesystem.
function directory(zip: Buffer, budget: Budget) {
  // The end record is followed only by the declared uint16-length comment.
  let end = zip.length - 22;
  while (end >= 0 && zip.length - end - 22 <= 0xffff) {
    if (
      zip.readUInt32LE(end) === 0x06054b50 &&
      end + 22 + zip.readUInt16LE(end + 20) === zip.length
    )
      break;
    end--;
  }
  check(end >= 0 && zip.length - end - 22 <= 0xffff);
  const count = zip.readUInt16LE(end + 10);
  let cursor = zip.readUInt32LE(end + 16);
  check(
    zip.readUInt32LE(end + 4) === 0 &&
      zip.readUInt16LE(end + 8) === count &&
      cursor + zip.readUInt32LE(end + 12) === end,
  );
  budget.entries += count;
  if (budget.entries >= 0xffff) throw new CourseInputError(oversized);
  const start = cursor;
  const entries = [];
  const ranges = [];
  for (let i = 0; i < count; i++) {
    check(cursor + 46 <= end && zip.readUInt32LE(cursor) === 0x02014b50);
    const flags = zip.readUInt16LE(cursor + 8);
    const method = zip.readUInt16LE(cursor + 10);
    const crc = zip.readUInt32LE(cursor + 16);
    const compressed = zip.readUInt32LE(cursor + 20);
    const size = zip.readUInt32LE(cursor + 24);
    const length = zip.readUInt16LE(cursor + 28);
    const attributes = zip.readUInt32LE(cursor + 38);
    const local = zip.readUInt32LE(cursor + 42);
    const path = zip.subarray(cursor + 46, cursor + 46 + length);
    // Only deflate options, trailing descriptor and UTF-8 flags. Reject
    // Unix links/devices and Windows reparse points even on skipped files.
    const kind = (attributes >>> 16) & 0xf000;
    check(
      (flags & ~0x080e) === 0 &&
        (method === 0 || method === 8) &&
        (kind === 0 || kind === 0x8000 || kind === 0x4000) &&
        (attributes & 0x400) === 0 &&
        zip.readUInt16LE(cursor + 34) === 0,
    );
    cursor += 46 + length + zip.readUInt16LE(cursor + 30) + zip.readUInt16LE(cursor + 32);
    check(cursor <= end);
    budget.output += size;
    if (budget.output > byteLimit) throw new CourseInputError(oversized);

    const name = new TextDecoder("utf-8", { fatal: true }).decode(path).replaceAll("\\", "/");
    const parts = name.split("/");
    const base = parts.pop()!;
    check(
      !!name &&
        !name.startsWith("/") &&
        !/[:\p{Cc}\p{Cf}]/u.test(name) &&
        !parts.includes("..") &&
        base !== ".." &&
        base !== ".",
    );
    const folder = !base || kind === 0x4000 || (attributes & 0x10) !== 0;
    check(!folder || size === 0);
    const hidden =
      parts.some((p) => p === "__MACOSX" || (p !== "." && p.startsWith("."))) ||
      base.startsWith(".");

    check(
      local + 30 <= start &&
        zip.readUInt32LE(local) === 0x04034b50 &&
        zip.readUInt16LE(local + 6) === flags &&
        zip.readUInt16LE(local + 8) === method &&
        zip.readUInt16LE(local + 26) === length &&
        zip.subarray(local + 30, local + 30 + length).equals(path),
    );
    const offset = local + 30 + length + zip.readUInt16LE(local + 28);
    const dataEnd = offset + compressed;
    let next = dataEnd;
    check(dataEnd <= start);
    const matches = (at: number) =>
      zip.readUInt32LE(at) === crc &&
      zip.readUInt32LE(at + 4) === compressed &&
      zip.readUInt32LE(at + 8) === size;
    if (flags & 8) {
      // Streaming writers may not know these fields until the descriptor.
      const placeholder = (at: number, value: number) =>
        zip.readUInt32LE(at) === 0 || zip.readUInt32LE(at) === value;
      check(
        placeholder(local + 14, crc) &&
          placeholder(local + 18, compressed) &&
          placeholder(local + 22, size),
      );
      if (zip.readUInt32LE(next) === 0x08074b50 && !matches(next)) next += 4;
      check(next + 12 <= start && matches(next));
      next += 12;
    } else check(matches(local + 14));
    ranges.push({ local, next });
    entries.push({ base, folder, hidden, method, size, crc, bytes: zip.subarray(offset, dataEnd) });
  }
  check(cursor === end);
  // Two entries must never expand the same compressed bytes.
  ranges.sort((a, b) => a.local - b.local);
  for (let i = 1; i < ranges.length; i++) check(ranges[i - 1]!.next <= ranges[i]!.local);
  return entries;
}

const supported = /\.(pdf|txt)$/i;

export async function selectFiles(files: (string | File)[]) {
  const selected: File[] = [];
  const skipped: string[] = [];
  const budget = { input: 0, output: 0, entries: 0 };
  // Reserve all ordinary names first, even when a ZIP comes before them.
  const names = new Set<string>();
  const plain: File[] = [];
  const key = (name: string) => name.normalize().toLowerCase();
  for (const file of files) {
    if (typeof file === "string" || /[\\/]/.test(file.name))
      throw new CourseInputError("Choose files with plain filenames.");
    plain.push(file);
    names.add(key(file.name));
  }
  const serials = new Map<string, number>();
  function unique(base: string) {
    let name = base;
    let serial = serials.get(base) ?? 1;
    while (names.has(key(name))) name = base.replace(supported, ` (${++serial}).$1`);
    serials.set(base, serial);
    names.add(key(name));
    return name;
  }

  const seen = new Set<string>();
  for (const file of plain) {
    if (!/\.zip$/i.test(file.name) || !file.size) {
      if (supported.test(file.name) && file.size) {
        const id = key(file.name);
        selected.push(seen.has(id) ? new File([file], unique(file.name)) : file);
        seen.add(id);
      } else skipped.push(file.name);
      continue;
    }
    budget.input += file.size;
    if (budget.input > byteLimit) throw new CourseInputError(oversized);
    try {
      const entries = directory(Buffer.from(await file.arrayBuffer()), budget);
      if (entries.every((entry) => entry.folder)) skipped.push(file.name);
      for (const { base, folder, hidden, method, size, crc, bytes } of entries) {
        const content =
          method === 0
            ? bytes
            : inflateRawSync(bytes, {
                maxOutputLength: Math.max(1, size),
                rejectGarbageAfterEnd: true,
              });
        check(content.length === size && crc32(content) === crc);
        if (folder) continue;
        if (hidden || !size || !supported.test(base)) skipped.push(base);
        else selected.push(new File([content], unique(base)));
      }
    } catch (error) {
      if (error instanceof CourseInputError) throw error;
      throw new CourseInputError(invalid);
    }
  }
  return { selected, skipped };
}
