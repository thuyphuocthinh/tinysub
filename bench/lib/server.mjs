import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = 47_831;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wav': 'audio/wav' };

function readRange(header, size) {
  const match = /bytes=(\d+)-(\d*)/.exec(header ?? '');
  if (!match) return null;
  return { start: Number(match[1]), end: match[2] ? Number(match[2]) : size - 1 };
}

function send(request, response, body, type) {
  const range = readRange(request.headers.range, body.length);
  response.setHeader('content-type', type);
  response.setHeader('accept-ranges', 'bytes');
  if (!range) {
    response.end(body);
    return;
  }
  response.statusCode = 206;
  response.setHeader('content-range', `bytes ${range.start}-${range.end}/${body.length}`);
  response.end(body.subarray(range.start, range.end + 1));
}

/** Chrome giữ mô hình đã tải theo địa chỉ trang, nên cổng phải cố định; cổng bận thì đành dùng cổng khác. */
async function listen(server) {
  const open = (port) =>
    new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', reject);
        resolve();
      });
    });
  await open(PORT).catch(() => open(0));
}

/** Máy chủ chỉ mở trong máy này. `files` là các tệp trong bộ nhớ, ưu tiên hơn `root`. */
export async function withServer({ root, files = new Map() }, task) {
  const server = http.createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const memory = files.get(name);
    const file = path.join(root, name === '/' ? 'index.html' : name);
    const isInside = file.startsWith(path.resolve(root)) && fs.existsSync(file) && fs.statSync(file).isFile();
    const body = memory ?? (isInside ? fs.readFileSync(file) : null);
    if (!body) {
      response.statusCode = 404;
      response.end();
      return;
    }
    send(request, response, body, TYPES[path.extname(name) || '.html'] ?? 'application/octet-stream');
  });
  await listen(server);
  try {
    return await task(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
