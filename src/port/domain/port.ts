import { z } from 'zod'
import { operationsSchema } from './operations'

const coordinates = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
])

const powerConnect = z.object({
  id: z.string().min(1),
  capacityKw: z.number().positive(),
  position: coordinates.optional(),
})

const charger = z.object({
  id: z.string().min(1),
  berth: z.string().min(1),
  position: coordinates,
  capacityKw: z.number().positive(),
  powerConnectId: z.string().min(1).optional(),
  socketIds: z.array(z.string().min(1)).nonempty().optional(),
})

const vessel = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.string().min(1),
  position: coordinates,
  heading: z.number().min(0).lt(360),
  chargerId: z.string().min(1),
  batteryPercent: z.number().min(0).max(100),
  powerKw: z.number().positive(),
  imo: z.string().regex(/^\d{7}$/).optional(),
  photoUrl: z.string().min(1).optional(),
  flag: z.object({
    country: z.string().min(1),
    imageUrl: z.string().min(1),
  }).optional(),
})

export const portSchema = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  center: coordinates,
  powerConnects: z.array(powerConnect).optional(),
  chargers: z.array(charger),
  vessels: z.array(vessel),
  operations: operationsSchema.optional(),
}).superRefine(({ powerConnects, chargers, vessels, operations }, context) => {
  const powerConnectIds = new Set(powerConnects?.map(({ id }) => id))
  if (powerConnects && powerConnectIds.size !== powerConnects.length) {
    context.addIssue({ code: 'custom', path: ['powerConnects'], message: 'Industrial Power Connect IDs must be unique.' })
  }
  const chargersById = new Map(chargers.map((item) => [item.id, item]))
  if (chargersById.size !== chargers.length) {
    context.addIssue({ code: 'custom', path: ['chargers'], message: 'Charger IDs must be unique.' })
  }
  for (const [index, item] of chargers.entries()) {
    if (item.powerConnectId && !powerConnectIds.has(item.powerConnectId)) {
      context.addIssue({ code: 'custom', path: ['chargers', index, 'powerConnectId'], message: 'The charger must reference an existing power distribution board.' })
    }
    if (item.socketIds && new Set(item.socketIds).size !== item.socketIds.length) {
      context.addIssue({ code: 'custom', path: ['chargers', index, 'socketIds'], message: 'Socket IDs must be unique within the charger.' })
    }
  }

  const vesselsById = new Map<string, z.infer<typeof vessel>>()
  const loads = new Map<string, number>()
  for (const [index, item] of vessels.entries()) {
    if (vesselsById.has(item.id)) {
      context.addIssue({ code: 'custom', path: ['vessels', index, 'id'], message: 'Vessel IDs must be unique.' })
    }
    const connectedCharger = chargersById.get(item.chargerId)
    if (!connectedCharger) {
      context.addIssue({ code: 'custom', path: ['vessels', index, 'chargerId'], message: 'Each vessel must be assigned to an existing charger.' })
    }
    const load = (loads.get(item.chargerId) ?? 0) + item.powerKw
    if (connectedCharger && load - connectedCharger.capacityKw > 1e-8) {
      context.addIssue({ code: 'custom', path: ['vessels', index, 'powerKw'], message: 'Total charging power exceeds the charger capacity.' })
    }
    loads.set(item.chargerId, load)
    vesselsById.set(item.id, item)
  }

  if (!operations) return
  for (const [index, call] of operations.portCalls.entries()) {
    if (!chargersById.has(call.chargerId)) {
      context.addIssue({ code: 'custom', path: ['operations', 'portCalls', index, 'chargerId'], message: 'A port call must reference an existing berth.' })
    }
  }
  const sessionVessels = new Set<string>()
  const usedSockets = new Map<string, Set<string>>()
  for (const [index, session] of operations.sessions.entries()) {
    const connectedVessel = vesselsById.get(session.vesselId)
    if (!connectedVessel || sessionVessels.has(session.vesselId)) {
      context.addIssue({ code: 'custom', path: ['operations', 'sessions', index, 'vesselId'], message: 'An active session must reference an existing vessel with no other active session.' })
    }
    if (session.startedAt > operations.observedAt || session.estimatedEndAt < operations.observedAt) {
      context.addIssue({ code: 'custom', path: ['operations', 'sessions', index], message: 'The observation time must fall within the session.' })
    }
    sessionVessels.add(session.vesselId)
    if (!connectedVessel) continue
    const { chargerId } = connectedVessel
    const socketIds = chargersById.get(chargerId)?.socketIds
    const sockets = usedSockets.get(chargerId) ?? new Set<string>()
    const { socketId } = session
    const missingOrUnknown = socketIds && (!socketId || !socketIds.includes(socketId))
    if (missingOrUnknown || (socketId && sockets.has(socketId))) {
      context.addIssue({ code: 'custom', path: ['operations', 'sessions', index, 'socketId'], message: 'Each active session must use a distinct socket on its charger.' })
    }
    if (socketId) {
      sockets.add(socketId)
      usedSockets.set(chargerId, sockets)
    }
  }
})

export type Port = z.infer<typeof portSchema>
export type PowerConnect = z.infer<typeof powerConnect>
export type Charger = z.infer<typeof charger>
export type Vessel = z.infer<typeof vessel>

export type Selection =
  | { kind: 'ipc'; id: PowerConnect['id'] }
  | { kind: 'charger'; id: Charger['id'] }
  | { kind: 'vessel'; id: Vessel['id'] }
  | { kind: 'session'; id: Vessel['id'] }

export type MapFilter = 'all' | 'vessels' | 'available' | 'charging'

export function chargingVesselsByCharger(port: Port) {
  const byCharger = new Map<string, Vessel[]>()
  for (const vessel of port.vessels) {
    const vessels = byCharger.get(vessel.chargerId) ?? []
    vessels.push(vessel)
    byCharger.set(vessel.chargerId, vessels)
  }
  return byCharger
}

export function chargingLoadKw(vessels: Vessel[]) {
  return vessels.reduce((load, vessel) => load + vessel.powerKw, 0)
}

export function chargingInfrastructure(port: Port) {
  const vesselsByCharger = chargingVesselsByCharger(port)
  const sessions = new Map(port.operations?.sessions.map((session) => [session.vesselId, session]))
  const chargers = port.chargers.map((charger) => {
    const vessels = vesselsByCharger.get(charger.id) ?? []
    return {
      ...charger,
      loadKw: chargingLoadKw(vessels),
      sessions: vessels.flatMap((vessel) => {
        const session = sessions.get(vessel.id)
        return session ? [{ ...session, vessel }] : []
      }),
    }
  })
  const boards = (port.powerConnects ?? []).map((board) => {
    const connected = chargers.filter((charger) => charger.powerConnectId === board.id)
    return { ...board, chargers: connected, loadKw: connected.reduce((load, charger) => load + charger.loadKw, 0) }
  })
  const unassigned = chargers.filter((charger) => !charger.powerConnectId)
  return { boards, unassigned }
}

export function selectionMarker(port: Port, selection: Selection) {
  if (selection.kind !== 'session') return selection
  if (!port.operations?.sessions.some(({ vesselId }) => vesselId === selection.id)) return undefined
  const chargerId = port.vessels.find(({ id }) => id === selection.id)?.chargerId
  return chargerId ? { kind: 'charger', id: chargerId } as const : undefined
}

export function chargerIsVisible(filter: MapFilter, isOccupied: boolean) {
  return filter === 'all' || (isOccupied ? filter === 'charging' : filter === 'available')
}
