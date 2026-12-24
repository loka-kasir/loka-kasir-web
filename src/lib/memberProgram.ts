import type { Business } from '@/types'

/** Jenis usaha yang selalu bermember: kolam & kursus renang, gym. Kembaran
 *  `entity.MembershipVerticals` di server. */
export const MEMBERSHIP_VERTICALS = ['GYM', 'RENANG']

/** Jenis usaha yang boleh menyalakan saklar "Member & Latihan": biliar dan
 *  lapangan. Kembaran `entity.MemberProgramVerticals` di server. */
export const MEMBER_PROGRAM_VERTICALS = ['BILIAR', 'PADEL', 'MINI_SOCCER', 'FUTSAL', 'BADMINTON']

type ProgramBusiness = Pick<Business, 'business_vertical' | 'member_program_enabled'>

const codeOf = (business?: ProgramBusiness | null) =>
  (business?.business_vertical?.code ?? '').toUpperCase()

/** Usaha ini punya saklar "Member & Latihan" di Pengaturan. */
export function canEnableMemberProgram(business?: ProgramBusiness | null): boolean {
  return MEMBER_PROGRAM_VERTICALS.includes(codeOf(business))
}

/** Menu member berperiode berlaku: selalu untuk gym & renang, dan menurut
 *  saklar pemilik untuk biliar & lapangan. */
export function hasMemberProgram(business?: ProgramBusiness | null): boolean {
  return MEMBERSHIP_VERTICALS.includes(codeOf(business))
    || (business?.member_program_enabled === true && canEnableMemberProgram(business))
}
