const observedAt = Math.floor(Date.now() / 60_000) * 60_000
const at = (minutes: number) => observedAt + minutes * 60_000
const channels = (avg: number, l1l2: number, l2l3: number, l3l1: number) => ({ avg, l1l2, l2l3, l3l1 })

function chargerTelemetry(voltage: number, powerKw: number, amps: number) {
  const active = amps > 0
  const history = [-1.4, 0.6, -0.5, 0.4, -0.8, 0].map((delta, index) => {
    const loadFactor = [0.83, 0.92, 0.89, 0.97, 0.94, 1][index]
    return {
      recordedAt: at((index - 5) * 5),
      voltage: { l1l2: voltage + 1.1 + delta, l2l3: voltage - 1.7 - delta * 0.5, l3l1: voltage + 0.6 + delta * 0.3 },
      current: { l1: Math.round(amps * loadFactor * 0.99), l2: Math.round(amps * loadFactor * 1.01), l3: Math.round(amps * loadFactor) },
    }
  })
  const reactivePower = Math.round(powerKw * 0.19)
  const apparentPower = Math.hypot(powerKw, reactivePower)
  return { recordedAt: observedAt, history, readings: {
    u: channels(voltage, voltage + 1.1, voltage - 1.7, voltage + 0.6), thdu: channels(2.1, 2.2, 1.9, 2.2),
    uBalanced: channels(0.33, 0.26, 0.39, 0.34), f: channels(50.02, 50.02, 50.02, 50.02),
    i: { avg: amps }, thdi: active ? channels(4.5, 4.3, 4.7, 4.5) : {},
    p: channels(powerKw, powerKw * 0.99, powerKw * 1.01, powerKw),
    q: channels(reactivePower, reactivePower * 0.98, reactivePower * 1.02, reactivePower),
    s: channels(apparentPower, apparentPower * 0.99, apparentPower * 1.01, apparentPower),
    pf: active ? channels(0.98, 0.98, 0.98, 0.98) : {}, cos: active ? channels(0.99, 0.99, 0.99, 0.99) : {},
  } }
}

export const demoOperations = {
  observedAt,
  chargerTelemetryById: {
    'BCN-01': chargerTelemetry(401, 620, 896),
    'BCN-02': chargerTelemetry(399, 710, 1039),
    'BCN-03': chargerTelemetry(402, 0, 0),
    'BCN-04': chargerTelemetry(401.5, 0, 0),
    'BCN-05': chargerTelemetry(400.5, 0, 0),
    'BCN-06': chargerTelemetry(398.5, 0, 0),
    'BCN-07': chargerTelemetry(403, 0, 0),
  },
  monthlyPowerPeaksByIpc: {
    'IPC-01': { recordedAt: at(-1), powerKw: 890 },
    'IPC-02': { recordedAt: at(-2), powerKw: 970 },
  },
  sessions: [
    { vesselId: 'v-01', socketId: 'A', startedAt: at(-32), estimatedEndAt: at(22), deliveredEnergyKwh: 298, currentAmps: 775, voltageVolts: 800 },
    { vesselId: 'v-02', socketId: 'A', startedAt: at(-18), estimatedEndAt: at(47), deliveredEnergyKwh: 131, currentAmps: 606.25, voltageVolts: 800 },
    { vesselId: 'v-03', socketId: 'B', startedAt: at(-45), estimatedEndAt: at(14), deliveredEnergyKwh: 184, currentAmps: 300, voltageVolts: 750 },
  ],
  portCalls: [
    { id: 'pc-01', vesselId: 'v-01', vesselName: 'Mar Blava', vesselPeakKw: 648, voltageVolts: 690, frequencyHz: 50, chargerId: 'BCN-01', arrivalAt: at(-50), departureAt: at(42), plannedEnergyKwh: 560 },
    { id: 'pc-02', vesselId: 'v-02', vesselName: 'Catalunya', vesselPeakKw: 520, voltageVolts: 690, frequencyHz: 50, chargerId: 'BCN-02', arrivalAt: at(-35), departureAt: at(62), plannedEnergyKwh: 510 },
    { id: 'pc-03', vesselId: 'v-03', vesselName: 'Llevant', vesselPeakKw: 240, voltageVolts: 400, frequencyHz: 50, chargerId: 'BCN-02', arrivalAt: at(-60), departureAt: at(30), plannedEnergyKwh: 320 },
    { id: 'pc-04', vesselName: 'Costa Brava', voltageVolts: 690, frequencyHz: 50, chargerId: 'BCN-05', arrivalAt: at(90), departureAt: at(270), plannedEnergyKwh: 1200 },
    { id: 'pc-05', vesselName: 'Mediterrània', voltageVolts: 690, frequencyHz: 50, chargerId: 'BCN-02', arrivalAt: at(220), departureAt: at(390), plannedEnergyKwh: 850 },
    { id: 'pc-06', vesselName: 'Tramuntana', voltageVolts: 400, frequencyHz: 50, chargerId: 'BCN-04', arrivalAt: at(540), departureAt: at(690), plannedEnergyKwh: 540 },
    { id: 'pc-07', vesselName: 'Salina', voltageVolts: 690, frequencyHz: 50, chargerId: 'BCN-06', arrivalAt: at(720), departureAt: at(930), plannedEnergyKwh: 1100 },
    { id: 'pc-08', vesselName: 'Garbí', voltageVolts: 400, frequencyHz: 50, chargerId: 'BCN-05', arrivalAt: at(1170), departureAt: at(1370), plannedEnergyKwh: 650 },
  ],
}
