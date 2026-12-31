const FLUSH_FRAMES = 512;

class TinySubPassthroughProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunks = [];
    this.count = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || channel.length === 0) return true;
    this.chunks.push(new Float32Array(channel));
    this.count += channel.length;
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
