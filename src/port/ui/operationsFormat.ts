import { portTimeZone } from '../domain/operations'

const portTime = new Intl.DateTimeFormat('en-GB', { timeZone: portTimeZone, hour: '2-digit', minute: '2-digit' })
export const portDateTime = new Intl.DateTimeFormat('en-GB', { timeZone: portTimeZone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const readingNumber = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 })
export const time = (timestamp: number) => portTime.format(timestamp)
export const reading = (value: number | undefined, unit: string) => value === undefined
  ? 'Unavailable'
  : `${readingNumber.format(value)}\u00a0${unit}`
