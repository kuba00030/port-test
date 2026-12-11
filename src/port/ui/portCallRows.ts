import type { Port } from '../domain/port'

export function portCallRows(port: Port, operations: NonNullable<Port['operations']>) {
  const { observedAt, portCalls } = operations
  const chargers = new Map(port.chargers.map((charger) => [charger.id, charger]))
  const vessels = new Map(port.vessels.map((vessel) => [vessel.id, vessel]))

  return portCalls.filter(({ departureAt }) => departureAt > observedAt)
    .sort((a, b) => a.arrivalAt - b.arrivalAt)
    .map((call) => {
      const vessel = call.vesselId ? vessels.get(call.vesselId) : undefined
      return {
        ...call,
        photo: call.vesselPhotoUrl ?? vessel?.photoUrl,
        imo: call.vesselImo ?? vessel?.imo,
        charger: chargers.get(call.chargerId),
        arrived: call.arrivalAt <= observedAt,
      }
    })
}
