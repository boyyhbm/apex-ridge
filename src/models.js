// Handling values are game tuning, not factory telemetry.
import { vehicles } from './content/index.js'
export const models = vehicles.map(({ physics, ...meta }) => ({ ...meta, ...physics }))
