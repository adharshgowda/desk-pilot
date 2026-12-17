class PCM extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = options?.processorOptions?.targetRate || sampleRate;
    // Send 20 ms blocks at the provider’s target rate, resampling if hardware differs.
    this.chunk = new Int16Array(Math.round(this.targetRate / 50));
    this.offset = 0;
    this.step = sampleRate / this.targetRate;
    this.cursor = 0;
    this.prev = 0;
  }
  pushSample(sample) {
    this.chunk[this.offset++] = Math.max(-1, Math.min(1, sample)) * 32767;
    if (this.offset === this.chunk.length) {
      this.port.postMessage(this.chunk.buffer);
      this.offset = 0;
    }
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel || !channel.length) return true;
    if (sampleRate === this.targetRate) {
      for (let i = 0; i < channel.length; i++) this.pushSample(channel[i]);
      return true;
    }
    while (this.cursor < channel.length) {
      const idx = Math.floor(this.cursor);
      const frac = this.cursor - idx;
      const a = idx < 0 ? this.prev : channel[idx];
      const b = idx + 1 < channel.length ? channel[idx + 1] : a;
      this.pushSample(a + (b - a) * frac);
      this.cursor += this.step;
    }
    this.prev = channel[channel.length - 1];
    this.cursor -= channel.length;
    return true;
  }
}
registerProcessor("pcm", PCM);
