import type { CommitteeSeat } from '../providers/types.ts';

/**
 * Does a member's committee cover the industry of the company they traded?
 *
 * The company side is the Standard Industrial Classification (SIC) code SEC
 * keeps on every registrant. The committee side is a short, hand-written list
 * of which committees' jurisdiction plainly covers which industry. Both are
 * deliberately coarse: the result is shown as context ("this committee's
 * subject area includes this company's industry"), never as a finding.
 *
 * Kept small and visible on purpose. A committee is listed against an
 * industry only where its jurisdiction over that industry is direct and
 * well known; Appropriations, Oversight and similar cross-cutting
 * committees are left out because they would match everything.
 */

export type Industry =
  | 'banking and finance'
  | 'insurance'
  | 'energy'
  | 'health care'
  | 'defense'
  | 'technology and telecom'
  | 'agriculture and food'
  | 'transportation';

/** Inclusive SIC ranges, checked in order: the first match wins. */
const SIC_RANGES: { from: number; to: number; industry: Industry }[] = [
  // Health insurers and HMOs sit inside the finance block, so they come first.
  { from: 6324, to: 6324, industry: 'health care' },
  { from: 2830, to: 2836, industry: 'health care' }, // drugs, biologics
  { from: 3841, to: 3851, industry: 'health care' }, // medical instruments, devices
  { from: 5122, to: 5122, industry: 'health care' }, // drug wholesale
  { from: 8000, to: 8099, industry: 'health care' }, // health services
  { from: 6300, to: 6411, industry: 'insurance' },
  { from: 6000, to: 6799, industry: 'banking and finance' },
  { from: 1000, to: 1499, industry: 'energy' }, // mining, coal, oil and gas
  { from: 2900, to: 2999, industry: 'energy' }, // refining
  { from: 4900, to: 4991, industry: 'energy' }, // utilities, pipelines
  { from: 3480, to: 3489, industry: 'defense' }, // ordnance
  { from: 3720, to: 3732, industry: 'defense' }, // aircraft, ships
  { from: 3760, to: 3769, industry: 'defense' }, // missiles, space vehicles
  { from: 3812, to: 3812, industry: 'defense' }, // guidance, navigation
  { from: 3570, to: 3579, industry: 'technology and telecom' }, // computers
  { from: 3660, to: 3679, industry: 'technology and telecom' }, // comms equipment, semiconductors
  { from: 4810, to: 4899, industry: 'technology and telecom' }, // telecom, broadcasting
  { from: 7370, to: 7379, industry: 'technology and telecom' }, // software, services
  { from: 100, to: 999, industry: 'agriculture and food' },
  { from: 2000, to: 2099, industry: 'agriculture and food' },
  { from: 2870, to: 2879, industry: 'agriculture and food' }, // fertilisers, pesticides
  { from: 3711, to: 3716, industry: 'transportation' }, // motor vehicles
  { from: 4000, to: 4799, industry: 'transportation' }, // rail, trucking, air, shipping
];

/** Committee code -> the industries its jurisdiction directly covers. */
export const COMMITTEE_INDUSTRIES: Record<string, readonly Industry[]> = {
  // House
  HSBA: ['banking and finance', 'insurance'], // Financial Services
  HSIF: ['energy', 'health care', 'technology and telecom'], // Energy and Commerce
  HSAS: ['defense'], // Armed Services
  HSAG: ['agriculture and food'], // Agriculture
  HSPW: ['transportation'], // Transportation and Infrastructure
  HSII: ['energy'], // Natural Resources
  HSWM: ['health care'], // Ways and Means (Medicare)
  HSSY: ['technology and telecom'], // Science, Space, and Technology
  // Senate
  SSBK: ['banking and finance', 'insurance'], // Banking, Housing, and Urban Affairs
  SSEG: ['energy'], // Energy and Natural Resources
  SSHR: ['health care'], // Health, Education, Labor, and Pensions
  SSFI: ['health care'], // Finance (Medicare, Medicaid)
  SSAS: ['defense'], // Armed Services
  SSAF: ['agriculture and food'], // Agriculture, Nutrition, and Forestry
  SSCM: ['technology and telecom', 'transportation'], // Commerce, Science, and Transportation
};

/** The industry an SIC code falls in, or null when none of the above. */
export function industryForSic(sic: number | string | null | undefined): Industry | null {
  const code = typeof sic === 'string' ? Number.parseInt(sic, 10) : sic;
  if (code == null || !Number.isFinite(code)) return null;
  return SIC_RANGES.find((r) => code >= r.from && code <= r.to)?.industry ?? null;
}

/** The member's seats whose committee covers this industry. */
export function overlappingSeats(seats: readonly CommitteeSeat[], industry: Industry | null): CommitteeSeat[] {
  if (!industry) return [];
  return seats.filter((seat) => COMMITTEE_INDUSTRIES[seat.code]?.includes(industry));
}
