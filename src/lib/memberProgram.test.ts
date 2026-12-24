import { describe, expect, it } from 'vitest'
import { landingPathFor } from '@/lib/landing'
import type { Business } from '@/types'
import { canEnableMemberProgram, hasMemberProgram } from './memberProgram'

const biz = (code: string, enabled?: boolean) =>
  ({ business_vertical: { code }, member_program_enabled: enabled }) as unknown as Business

describe('hasMemberProgram', () => {
  it('gym & renang selalu; biliar & lapangan menurut saklar; usaha lain tidak', () => {
    expect(hasMemberProgram(biz('GYM'))).toBe(true)
    expect(hasMemberProgram(biz('RENANG', false))).toBe(true)
    expect(hasMemberProgram(biz('BILIAR'))).toBe(false)
    expect(hasMemberProgram(biz('BILIAR', true))).toBe(true)
    expect(hasMemberProgram(biz('FUTSAL', true))).toBe(true)
    expect(hasMemberProgram(biz('RENTAL_PS', true))).toBe(false)
    expect(hasMemberProgram(undefined)).toBe(false)
  })
  it('saklar hanya ditawarkan di biliar & lapangan', () => {
    expect(canEnableMemberProgram(biz('biliar'))).toBe(true)
    expect(canEnableMemberProgram(biz('GYM'))).toBe(false)
    expect(canEnableMemberProgram(null)).toBe(false)
  })
})

it('menu member tidak menjadi halaman pendaratan selama saklarnya mati', () => {
  const access = { can: () => false, canAny: (...c: string[]) => c.includes('member.checkin'), isPro: true, verticalCode: 'BILIAR' }
  expect(landingPathFor({ ...access, memberProgram: true })).toBe('/gym/members')
  expect(landingPathFor({ ...access, memberProgram: false })).not.toBe('/gym/members')
})
