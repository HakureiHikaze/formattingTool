import type { Preset } from '../types'

const API = '/api/presets'

export async function loadAll(): Promise<Preset[]> {
  const res = await fetch(API)
  if (!res.ok) return []
  return res.json()
}

export async function save(preset: Preset): Promise<Preset[]> {
  const res = await fetch(API, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preset }),
  })
  if (!res.ok) throw new Error('Failed to save preset')
  return res.json()
}

export async function remove(id: string): Promise<Preset[]> {
  const res = await fetch(`${API}?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw new Error('Failed to delete preset')
  return res.json()
}

export async function getById(id: string): Promise<Preset | undefined> {
  const all = await loadAll()
  return all.find((p) => p.id === id)
}

export function exportAll(): Promise<string> {
  return loadAll().then((all) => JSON.stringify(all, null, 2))
}

export async function importAll(json: string): Promise<Preset[]> {
  const parsed = JSON.parse(json)
  if (!Array.isArray(parsed)) throw new Error('Invalid format: expected an array')
  // Import replaces all; upload each preset
  const all = await loadAll()
  // Remove all existing
  for (const p of all) {
    await remove(p.id)
  }
  // Save all imported
  let result: Preset[] = []
  for (const p of parsed as Preset[]) {
    result = await save(p)
  }
  return result
}
