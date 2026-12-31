const FLUSH_FRAMES = 512;

class TinySubPassthroughProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunks = [];
    this.count = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0] || input[0].length === 0) return true;

    const frames = input[0].length;
    const mono = new Float32Array(frames);
    if (input.length === 1) {
      mono.set(input[0]);
    } else {
      const inv = 1 / input.length;
      for (let ch = 0; ch < input.length; ch++) {
        const channel = input[ch];
        if (!channel) continue;
        for (let i = 0; i < frames; i++) mono[i] += channel[i] * inv;
      }
    }

    this.chunks.push(mono);
    this.count += frames;
    if (this.count >= FLUSH_FRAMES) {
      const merged = new Float32Array(this.count);
      let offset = 0;
      for (const chunk of this.chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }
      this.chunks = [];
      this.count = 0;
      this.port.postMessage(merged, [merged.buffer]);
    }
    return true;
  }
}

registerProcessor('tinysub-passthrough-processor', TinySubPassthroughProcessor);
