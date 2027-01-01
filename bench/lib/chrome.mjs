/** Chrome chạy ẩn với hồ sơ riêng trong thư mục cache, không đụng tới Chrome của người dùng. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const KNOWN_PATHS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
];

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChrome() {
  const found = KNOWN_PATHS.find((item) => item && fs.existsSync(item));
  if (!found) throw new Error('Không tìm thấy Google Chrome. Đặt biến môi trường CHROME_PATH rồi chạy lại.');
  return found;
}

class DevTools {
  #nextId = 0;
  #buffer = '';
  #pending = new Map();

  constructor(child) {
    this.child = child;
    child.stdio[4].on('data', (chunk) => this.#receive(String(chunk)));
    child.once('exit', () => {
      for (const { reject } of this.#pending.values()) reject(new Error('Chrome đã đóng giữa chừng'));
      this.#pending.clear();
    });
  }

  #receive(chunk) {
    const messages = (this.#buffer + chunk).split('\0');
    this.#buffer = messages.pop() ?? '';
    for (const { id, error, result } of messages.map((item) => JSON.parse(item))) {
      const waiter = this.#pending.get(id);
      if (!waiter) continue;
      this.#pending.delete(id);
      if (error) waiter.reject(new Error(`${waiter.method}: ${error.message}`));
      else waiter.resolve(result);
    }
  }

  send(method, params = {}, sessionId = undefined) {
    this.#nextId += 1;
    const id = this.#nextId;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject, method });
      this.child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
  }

  async findTarget(matches) {
    const { targetInfos } = await this.send('Target.getTargets', { filter: [{}] });
    return targetInfos.find(matches);
  }

  /** Chạy mã trong trang như vừa có người bấm: Chrome đòi vậy mới cho tải gói dịch. */
  async attach(targetId) {
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    await this.send('Runtime.enable', {}, sessionId);
    const evaluate = async (expression) => {
      const options = { expression, awaitPromise: true, returnByValue: true, userGesture: true };
      const { result, exceptionDetails } = await this.send('Runtime.evaluate', options, sessionId);
      if (exceptionDetails) {
        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      }
      return result.value;
    };
    return { targetId, evaluate };
  }

  async open(url) {
    const { targetId } = await this.send('Target.createTarget', { url });
    const page = await this.attach(targetId);
    await waitUntil(() => page.evaluate(`document.readyState === 'complete' && location.href !== 'about:blank'`), 30_000);
    return page;
  }
}

export async function waitUntil(check, timeoutMs, stepMs = 200) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await wait(stepMs);
  }
  throw new Error(`Chờ quá ${Math.round(timeoutMs / 1_000)} giây`);
}

export async function withChrome({ cacheDir, profile, args = [] }, task) {
  const userDataDir = path.join(cacheDir, `chrome-${profile}`);
  const flags = ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${userDataDir}`, '--no-first-run'];
  const child = spawn(findChrome(), [...flags, ...args, 'about:blank'], {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
  });
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const chrome = new DevTools(child);
  try {
    return await task(chrome);
  } finally {
    await Promise.race([chrome.send('Browser.close').catch(() => undefined), wait(3_000)]);
    await Promise.race([exited, wait(3_000)]);
    child.kill();
  }
}
