export function phoneView({alpha, beta, gamma}) {
  if (![alpha, beta, gamma].every(Number.isFinite)) return null
  const radians = Math.PI / 180
  const a = alpha * radians, b = beta * radians, g = gamma * radians
  // Project the rear camera axis into east, north and up. This is independent
  // of whether the screen is held in portrait or landscape.
  const east = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g)
  const north = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g)
  const up = -Math.cos(b) * Math.cos(g)
  return {
    // Keep the last heading when the camera approaches vertical.
    yaw: Math.hypot(east, north) > .1 ? Math.atan2(east, -north) : undefined,
    pitch: Math.asin(Math.max(-1, Math.min(1, up))),
  }
}
