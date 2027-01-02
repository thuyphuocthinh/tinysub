/** Trộn về một kênh. Phim 5.1 để lời thoại ở kênh giữa, nên kênh giữa phải được giữ nguyên độ lớn. */
const SIDE_GAIN = Math.SQRT1_2;
const SURROUND_GAIN = 0.5;
/** Trái, phải, giữa, trầm, sau trái, sau phải. */
const SURROUND_51_GAINS = [SIDE_GAIN, SIDE_GAIN, 1, 0, SURROUND_GAIN, SURROUND_GAIN] as const;

export function monoGains(channelCount: number): readonly number[] {
  if (channelCount === SURROUND_51_GAINS.length) return SURROUND_51_GAINS;
  return Array.from({ length: channelCount }, () => 1 / channelCount);
}

export function mixToMono(channels: readonly Float32Array[]): Float32Array {
  const [first] = channels;
  if (!first || channels.length === 1) return first ?? new Float32Array(0);
  const mono = new Float32Array(first.length);
  const gains = monoGains(channels.length);
  channels.forEach((channel, index) => {
    const gain = gains[index] ?? 0;
    if (gain === 0) return;
    for (let at = 0; at < mono.length; at += 1) mono[at] = (mono[at] ?? 0) + (channel[at] ?? 0) * gain;
  });
  return mono;
}
