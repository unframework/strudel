const RECENT_SECONDS = 20;

const lastTriggeredAt = new Map();

const nowSeconds = () => performance.now() / 1000;

export const withOrbitTracking = (pattern, defaultOrbit) =>
  pattern.onTrigger((hap) => {
    const explicitOrbit = hap.value?.orbit;
    if (explicitOrbit == null && hap.context.dominantTrigger) return;
    lastTriggeredAt.set(explicitOrbit ?? defaultOrbit, nowSeconds());
  }, false);

export function getRecentOrbits() {
  const since = nowSeconds() - RECENT_SECONDS;
  return new Set([...lastTriggeredAt].filter(([, at]) => at >= since).map(([orbit]) => orbit));
}
