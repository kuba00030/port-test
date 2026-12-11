import { expect, it } from 'vitest'
import { chargerTelemetryFor, currentMonthPowerPeaksByIpc, forecastPowerByIpc, operationsSchema } from './operations'

it('sumuje zaplanowaną moc per IPC w chwilach rozpoczęcia i zakończenia zawinięć', () => {
  const hour = 3_600_000
  const portCalls = [
    { id: 'ongoing', chargerId: 'BCN-01', arrivalAt: 0, departureAt: 4 * hour, plannedEnergyKwh: 200 },
    { id: 'overlapping', chargerId: 'BCN-02', arrivalAt: 2 * hour, departureAt: 5 * hour, plannedEnergyKwh: 300 },
    { id: 'across-horizon', chargerId: 'BCN-03', arrivalAt: 23 * hour, departureAt: 27 * hour, plannedEnergyKwh: 400 },
    { id: 'unassigned', chargerId: 'BCN-04', arrivalAt: hour, departureAt: 2 * hour, plannedEnergyKwh: 700 },
  ].map((call) => ({ ...call, vesselName: 'Jednostka' }))
  const forecast = forecastPowerByIpc({ observedAt: hour, portCalls }, [
    { id: 'BCN-01', powerConnectId: 'IPC-01' },
    { id: 'BCN-02', powerConnectId: 'IPC-01' },
    { id: 'BCN-03', powerConnectId: 'IPC-02' },
    { id: 'BCN-04' },
  ], ['IPC-01', 'IPC-02', 'IPC-03'])

  expect(forecast.end).toBe(25 * hour)
  expect(forecast.series.map(({ id, points }) => [id, points.map(({ timestamp, powerKw }) => [timestamp / hour, powerKw])])).toEqual([
    ['IPC-01', [[1, 50], [2, 150], [4, 100], [5, 0], [25, 0]]],
    ['IPC-02', [[1, 0], [23, 100], [25, 100]]],
    ['IPC-03', [[1, 0], [25, 0]]],
  ])
  expect(forecast.series[0].points[1].vessels).toMatchObject([
    { id: 'ongoing', vesselName: 'Jednostka', chargerId: 'BCN-01', powerKw: 50 },
    { id: 'overlapping', vesselName: 'Jednostka', chargerId: 'BCN-02', powerKw: 100 },
  ])
  expect(forecast.series[0].points[3].vessels).toEqual([])
})

it('zachowuje osobne szczyty IPC z bieżącego miesiąca i odrzuca pomiary po czasie obserwacji', () => {
  const observedAt = Date.parse('2026-03-31T22:15:00Z')
  const firstPeak = { recordedAt: Date.parse('2026-03-31T22:00:00Z'), powerKw: 890 }
  const secondPeak = { recordedAt: observedAt, powerKw: 970 }
  const marchPeak = { recordedAt: Date.parse('2026-03-31T21:59:59Z'), powerKw: 1750 }
  const futurePeak = { recordedAt: observedAt + 1, powerKw: 1700 }
  const operations = operationsSchema.parse({
    observedAt, portCalls: [], sessions: [],
    monthlyPowerPeaksByIpc: { 'IPC-01': firstPeak, 'IPC-02': secondPeak, 'IPC-03': marchPeak, 'IPC-04': futurePeak },
  })

  expect([...currentMonthPowerPeaksByIpc(operations)]).toEqual([['IPC-01', firstPeak], ['IPC-02', secondPeak]])
  expect(currentMonthPowerPeaksByIpc({ observedAt }).size).toBe(0)
})

it('zachowuje osobną historię napięcia i prądu dla ładowarki oraz odróżnia zero od braku danych', () => {
  const first = {
    recordedAt: 1000,
    readings: { u: { avg: 400, l1l2: 398, l2l3: 400, l3l1: 402 }, q: { avg: 0 } },
    history: [{ recordedAt: 1000, voltage: { l1l2: 398, l2l3: 400, l3l1: 402 }, current: { l1: 0, l2: 9 } }],
  }
  const second = { recordedAt: 1001, readings: { p: { avg: 710 } } }
  const operations = operationsSchema.parse({
    observedAt: 1001, portCalls: [], sessions: [], chargerTelemetryById: { 'BCN-01': first, 'BCN-02': second },
  })

  expect(chargerTelemetryFor(operations, 'BCN-01')).toEqual(first)
  expect(chargerTelemetryFor(operations, 'BCN-02')).toEqual(second)
  expect(chargerTelemetryFor(operations, 'BCN-03')).toBeUndefined()
  expect(chargerTelemetryFor(operations, 'toString')).toBeUndefined()
})
