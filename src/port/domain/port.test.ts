import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { portQuery } from '../api/port-api'
import mock from '../mocks/barcelona.json'
import { demoOperations } from '../mocks/operations'
import { chargerIsVisible, chargingInfrastructure, chargingVesselsByCharger, portSchema, selectionMarker } from './port'

describe('Port w Barcelonie', () => {
  it('ładuje dane przez TanStack Query i wylicza zajętość stanowisk', async () => {
    const port = await new QueryClient().fetchQuery(portQuery())
    const occupied = chargingVesselsByCharger(port)
    expect(port.id).toBe('barcelona')
    expect(occupied.size).toBe(2)
    expect(port.chargers.filter((charger) => !occupied.has(charger.id))).toHaveLength(5)
    expect(occupied.get('BCN-02')?.map(({ name }) => name)).toEqual(['Catalunya', 'Llevant'])
  })

  it('sumuje obciążenie i prowadzi obie sesje do tej samej ładowarki', () => {
    const port = portSchema.parse({ ...mock, operations: demoOperations })
    const { boards } = chargingInfrastructure(port)
    const secondBoard = boards.find(({ id }) => id === 'IPC-02')
    const charger = secondBoard?.chargers.find(({ id }) => id === 'BCN-02')
    expect(secondBoard?.loadKw).toBe(710)
    expect(charger?.loadKw).toBe(710)
    expect(charger?.sessions.map(({ socketId }) => socketId)).toEqual(['A', 'B'])
    expect(selectionMarker(port, { kind: 'session', id: 'v-02' })).toEqual({ kind: 'charger', id: 'BCN-02' })
    expect(selectionMarker(port, { kind: 'session', id: 'v-03' })).toEqual({ kind: 'charger', id: 'BCN-02' })
    const sharedBoard = portSchema.parse({
      ...port,
      chargers: port.chargers.map((item) => item.id === 'BCN-01' ? { ...item, powerConnectId: 'IPC-02' } : item),
    })
    expect(chargingInfrastructure(sharedBoard).boards.find(({ id }) => id === 'IPC-02')?.loadKw).toBe(1330)
  })

  it.each(['A', 'C', undefined])('odrzuca zajęte, nieistniejące lub brakujące gniazdo (%s)', (socketId) => {
    const operations = structuredClone(demoOperations)
    const sessions = operations.sessions.map((session, index) => index === 2 ? { ...session, socketId } : session)
    const result = portSchema.safeParse({ ...mock, operations: { ...operations, sessions } })
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['operations', 'sessions', 2, 'socketId']])
  })

  it('zachowuje pozycję IPC i przyjmuje rozdzielnię bez współrzędnych', () => {
    const [located, { position, ...unlocated }] = mock.powerConnects
    const port = portSchema.parse({ ...mock, powerConnects: [located, unlocated] })
    const { boards } = chargingInfrastructure(port)
    expect(boards[0].position).toEqual(located.position)
    expect(selectionMarker(port, { kind: 'ipc', id: located.id })).toEqual({ kind: 'ipc', id: located.id })
    expect(boards[1].position).toBeUndefined()
    expect(boards[1].chargers).toHaveLength(3)
  })

  it('obsługuje dane bez rozdzielni i gniazd', () => {
    const { powerConnects, ...legacy } = mock
    const chargers = legacy.chargers.map(({ powerConnectId, socketIds, ...charger }) => charger)
    const sessions = demoOperations.sessions.map(({ socketId, ...session }) => session)
    const port = portSchema.parse({ ...legacy, chargers, operations: { ...demoOperations, sessions } })
    expect(chargingInfrastructure(port).unassigned).toHaveLength(7)
  })

  it('odrzuca nieistniejącą ładowarkę i moc przekraczającą limit stanowiska', () => {
    const invalid = structuredClone(mock)
    invalid.vessels[0].chargerId = 'BCN-99'
    invalid.vessels[2].powerKw = 300
    const result = portSchema.safeParse(invalid)
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['vessels', 0, 'chargerId'],
      ['vessels', 2, 'powerKw'],
    ])
  })

  it('filtruje stanowiska według zajętości i typu obiektu', () => {
    expect(chargerIsVisible('all', false)).toBe(true)
    expect(chargerIsVisible('vessels', true)).toBe(false)
    expect(chargerIsVisible('available', false)).toBe(true)
    expect(chargerIsVisible('available', true)).toBe(false)
    expect(chargerIsVisible('charging', true)).toBe(true)
    expect(chargerIsVisible('charging', false)).toBe(false)
  })
})
