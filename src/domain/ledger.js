// Double-entry bookkeeping. Every balance and report in the system is read
// from journal lines through these functions, so the numbers always agree.
import { round2, toPiasters } from './money.js'

// Which side increases an account of each type.
export const NORMAL = { asset: 1, expense: 1, liability: -1, equity: -1, revenue: -1 }

export function assertBalanced(lines) {
  let debit = 0
  let credit = 0
  for (const line of lines) {
    const d = toPiasters(line.debit ?? 0)
    const c = toPiasters(line.credit ?? 0)
    if (!d && !c) throw new Error('empty-line')
    debit += d
    credit += c
  }
  if (debit !== credit || debit === 0) throw new Error('unbalanced')
}

// Map of account code → net (debit − credit) over posted entries in [from, to].
export function balances(entries, { from, to } = {}) {
  const net = new Map()
  for (const entry of entries) {
    if (entry.status !== 'posted') continue
    if (from && entry.date < from) continue
    if (to && entry.date > to) continue
    for (const line of entry.lines) {
      const delta = toPiasters(line.debit ?? 0) - toPiasters(line.credit ?? 0)
      net.set(line.account, (net.get(line.account) ?? 0) + delta)
    }
  }
  for (const [code, piasters] of net) net.set(code, piasters / 100)
  return net
}

export const signedBalance = (type, net) => round2(net * NORMAL[type]) || 0

export function trialBalance(entries, accounts, range) {
  const net = balances(entries, range)
  const rows = []
  for (const account of accounts) {
    const n = net.get(account.code) ?? 0
    if (!n) continue
    rows.push({ code: account.code, name: account.name, type: account.type, debit: n > 0 ? n : 0, credit: n < 0 ? -n : 0 })
  }
  rows.sort((a, b) => a.code.localeCompare(b.code))
  const sum = (key) => round2(rows.reduce((s, r) => s + r[key], 0))
  return { rows, debit: sum('debit'), credit: sum('credit') }
}
