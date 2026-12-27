/** Min/max-preserving downsample used before chart payloads and rendering. */
export function downsampleChartSamples<T extends { price: number }>(
  samples: T[],
  maxPoints = 220
): T[] {
  if (samples.length <= maxPoints) return samples;
  const important = new Set<number>([0, samples.length - 1]);
  let lowest = 0;
  let highest = 0;
  samples.forEach((sample, index) => {
    if (sample.price < samples[lowest].price) lowest = index;
    if (sample.price > samples[highest].price) highest = index;
  });
  important.add(lowest);
  important.add(highest);
  const remaining = Math.max(0, maxPoints - important.size);
  const step = (samples.length - 1) / (remaining + 1);
  for (let i = 1; i <= remaining; i += 1) {
    important.add(Math.round(i * step));
  }
  return [...important]
    .sort((a, b) => a - b)
    .slice(0, maxPoints)
    .map((index) => samples[index]);
}
