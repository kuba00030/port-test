import { z } from 'zod'

const timestamp = z.number().int().nonnegative()
export const portTimeZone = 'Europe/Madrid'
const portMonth = new Intl.DateTimeFormat('en-GB', { timeZone: portTimeZone, month: 'numeric', year: 'numeric' })

const portCallSchema = z.object({
  id: z.string().min(1),
  vesselName: z.string().min(1),
  vesselId: z.string().min(1).optional(),
  vesselImo: z.string().regex(/^\d{7}$/).optional(),
  vesselPhotoUrl: z.string().min(1).optional(),
  vesselPeakKw: z.number().nonnegative().optional(),
  voltageVolts: z.number().nonnegative().optional(),
  frequencyHz: z.number().nonnegative().optional(),
  chargerId: z.string().min(1),
  arrivalAt: timestamp,
  departureAt: timestamp,
  plannedEnergyKwh: z.number().nonnegative(),
}).refine((call) => call.departureAt > call.arrivalAt, {
  path: ['departureAt'],
  message: 'Departure must be after arrival.',
})

const chargerMetric = z.enum(['u', 'thdu', 'uBalanced', 'f', 'i', 'thdi', 'p', 'q', 's', 'pf', 'cos'])
const chargerChannels = z.partialRecord(z.enum(['avg', 'l1l2', 'l2l3', 'l3l1']), z.number())
const chargerTelemetrySchema = z.object({
  recordedAt: timestamp,
  readings: z.partialRecord(chargerMetric, chargerChannels),
  history: z.array(z.object({
    recordedAt: timestamp,
    voltage: z.partialRecord(z.enum(['l1l2', 'l2l3', 'l3l1']), z.number().nonnegative()).optional(),
    current: z.partialRecord(z.enum(['l1', 'l2', 'l3']), z.number().nonnegative()).optional(),
  })).optional(),
})

export type ChargerTelemetry = z.infer<typeof chargerTelemetrySchema>

export const operationsSchema = z.object({
  observedAt: timestamp,
  chargerTelemetryById: z.record(z.string().min(1), chargerTelemetrySchema).optional(),
  monthlyPowerPeaksByIpc: z.record(z.string().min(1), z.object({
    recordedAt: timestamp,
    powerKw: z.number().nonnegative(),
  })).optional(),
  portCalls: z.array(portCallSchema),
  sessions: z.array(z.object({
    vesselId: z.string().min(1),
    socketId: z.string().min(1).optional(),
    startedAt: timestamp,
    estimatedEndAt: timestamp,
    deliveredEnergyKwh: z.number().nonnegative(),
    currentAmps: z.number().nonnegative().optional(),
    voltageVolts: z.number().nonnegative().optional(),
  })),
})

export function chargerTelemetryFor(operations: z.infer<typeof operationsSchema> | undefined, id: string) {
  const telemetry = operations?.chargerTelemetryById
  return telemetry && Object.hasOwn(telemetry, id) ? telemetry[id] : undefined
}

export function currentMonthPowerPeaksByIpc({ observedAt, monthlyPowerPeaksByIpc }: Pick<z.infer<typeof operationsSchema>, 'observedAt' | 'monthlyPowerPeaksByIpc'>) {
  const month = portMonth.format(observedAt)
  return new Map(Object.entries(monthlyPowerPeaksByIpc ?? {}).filter(([, { recordedAt }]) =>
    recordedAt <= observedAt && portMonth.format(recordedAt) === month,
  ))
}

const hourMs = 3_600_000

export function forecastPowerByIpc(
  { observedAt: start, portCalls }: Pick<z.infer<typeof operationsSchema>, 'observedAt' | 'portCalls'>,
  chargers: ReadonlyArray<{ id: string; powerConnectId?: string }>,
  ipcIds: readonly string[],
) {
  const end = start + 24 * hourMs
  const ipcByCharger = new Map(chargers.map(({ id, powerConnectId }) => [id, powerConnectId]))
  const calls = portCalls.filter(({ arrivalAt, departureAt }) => arrivalAt < end && departureAt > start)
    .map(({ id, vesselName, chargerId, arrivalAt, departureAt, plannedEnergyKwh }) => ({
      id, vesselName, chargerId, ipcId: ipcByCharger.get(chargerId), arrivalAt, departureAt,
      powerKw: plannedEnergyKwh * hourMs / (departureAt - arrivalAt),
    }))

  const series = ipcIds.map((id) => {
    const assigned = calls.filter(({ ipcId }) => ipcId === id)
    const changes = assigned.flatMap(({ arrivalAt, departureAt }) => [arrivalAt, departureAt])
      .filter((timestamp) => start < timestamp && timestamp < end)
    const timestamps = [start, ...new Set(changes), end].sort((a, b) => a - b)
    const points = timestamps.map((timestamp) => {
      const sampleAt = Math.min(timestamp, end - 1)
      const vessels = assigned.filter(({ arrivalAt, departureAt, powerKw }) =>
        arrivalAt <= sampleAt && sampleAt < departureAt && powerKw > 0,
      )
      return { timestamp, powerKw: vessels.reduce((total, vessel) => total + vessel.powerKw, 0), vessels }
    })
    return { id, points }
  })

  return { start, end, series }
}
