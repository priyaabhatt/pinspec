import { describe, expect, it } from 'vitest'
import { tidy } from './comment'

describe('tidy', () => {
  it('trims, collapses spaces and capitalises', () => {
    expect(tidy('  make   it\twider  ')).toBe('Make it wider')
    expect(tidy('a\n\n\n\nb')).toBe('A\n\nb')
  })

  it('keeps the case of a URL, path or code at the start', () => {
    expect(tidy('https://github.com/x is broken')).toBe('https://github.com/x is broken')
    expect(tidy('--gap should be 12px')).toBe('--gap should be 12px')
    expect(tidy('onClick fires twice')).toBe('onClick fires twice')
    expect(tidy('make it wider')).toBe('Make it wider')
  })
})
