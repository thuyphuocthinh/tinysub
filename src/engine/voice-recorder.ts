/** Thu giọng người học từ lúc bấm thu tới lúc bấm dừng. Tiếng chỉ nằm trong bộ nhớ, không ghi ra đâu cả. */
import { findVoice, type VoiceClip } from '../domain/voice-clip';

const WORKLET_FILE = 'pcm-passthrough.worklet.js';
const WORKLET_NAME = 'tinysub-passthrough-processor';
/** Video đang dừng lúc thu nên không cần khử tiếng vọng. */
const MIC_OPTIONS: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: true,
  autoGainControl: true,
};

/** `not_kept`: Chrome chỉ cho dùng một lần, trang xin quyền vừa đóng là quên. */
export type MicProblem = 'denied' | 'not_kept' | 'no_device' | 'failed';

export function toMicProblem(error: unknown): MicProblem {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'denied';
  return name === 'NotFoundError' ? 'no_device' : 'failed';
}

/** Hỏi quyền rồi tắt micro ngay. */
export async function requestMicAccess(): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  for (const track of stream.getTracks()) track.stop();
}

function readMicPermission(): Promise<PermissionStatus> {
  return navigator.permissions.query({ name: 'microphone' as PermissionName });
}

/** `null` khi dùng được micro mà không phải hỏi. */
export async function checkMicAccess(): Promise<MicProblem | null> {
  const { state } = await readMicPermission();
  if (state === 'granted') return null;
  return state === 'denied' ? 'denied' : 'not_kept';
}

export async function explainMicProblem(error: unknown): Promise<MicProblem> {
  const problem = toMicProblem(error);
  return problem === 'denied' ? ((await checkMicAccess()) ?? problem) : problem;
}

function joinChunks(chunks: readonly Float32Array[]): Float32Array {
  const joined = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  return joined;
}

export class VoiceRecorder {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private playing: AudioBufferSourceNode | null = null;
  private chunks: Float32Array[] = [];
  /** Tăng mỗi lần tắt micro: lần mở còn dở từ trước phải tự bỏ. */
  private turn = 0;

  /** Hoàn tất khi micro đã thật sự chạy, lúc đó mới mời người học nói. */
  async record(): Promise<void> {
    this.closeMic();
    const { turn } = this;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: MIC_OPTIONS });
    if (turn !== this.turn) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.stream = stream;
    const context = await this.prepareContext();
    if (turn !== this.turn) return;
    const node = new AudioWorkletNode(context, WORKLET_NAME);
    const started = new Promise<void>((resolve) => {
      node.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (turn === this.turn) this.chunks.push(event.data);
        resolve();
      };
    });
    context.createMediaStreamSource(stream).connect(node);
    await started;
  }

  /** Tắt micro và trả về phần có giọng nói. */
  finish(): VoiceClip | null {
    const samples = joinChunks(this.chunks);
    this.closeMic();
    return this.context ? findVoice(samples, this.context.sampleRate) : null;
  }

  closeMic(): void {
    this.turn += 1;
    this.chunks = [];
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  /** Chỉ hoàn tất khi phát trọn vẹn; bị ngắt giữa chừng thì im luôn, để không báo nhầm là đã nghe xong. */
  play(clip: VoiceClip): Promise<void> {
    this.stopPlaying();
    const context = this.context;
    if (!context) return Promise.resolve();
    const buffer = context.createBuffer(1, clip.samples.length, clip.sampleRate);
    buffer.getChannelData(0).set(clip.samples);
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(new GainNode(context, { gain: clip.gain })).connect(context.destination);
    this.playing = source;
    return new Promise((resolve) => {
      source.onended = () => {
        if (this.playing === source) resolve();
      };
      source.start(0, clip.startSec, clip.durationSec);
    });
  }

  stopPlaying(): void {
    this.playing?.stop();
    this.playing = null;
  }

  dispose(): void {
    this.closeMic();
    this.stopPlaying();
    void this.context?.close();
    this.context = null;
  }

  private async prepareContext(): Promise<AudioContext> {
    if (this.context) return this.context;
    const context = new AudioContext();
    this.context = context;
    await context.audioWorklet.addModule(chrome.runtime.getURL(WORKLET_FILE));
    return context;
  }
}
