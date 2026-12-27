import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

/** Lines from the last `bytes` of a file. Transcripts reach gigabytes, so never read them whole. */
export function tail(path, bytes) {
  let fd;
  try {
    fd = openSync(path, 'r');
    const { size } = fstatSync(fd);
    const buffer = Buffer.alloc(Math.min(size, bytes));
    readSync(fd, buffer, 0, buffer.length, size - buffer.length);
    return buffer.toString('utf8').split('\n').filter(Boolean);
  } catch {
    return [];
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
