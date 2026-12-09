import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { industryForSic, overlappingSeats } from '@/lib/industry';
import { isAbort } from '@/lib/http';
import { committeeSeatsFor } from '@/providers/congress/CongressProvider';
import { seatLabel } from '@/providers/congress/committees';
import { loadCompanyIndustry, type CompanyIndustry } from '@/providers/sec';
import type { CommitteeSeat, Signal } from '@/providers/types';
import { makeStyles, useTheme } from '@/ui/ThemeProvider';
import { font, radius, space, type } from '@/ui/theme';

interface Loaded {
  member: string;
  seats: CommitteeSeat[];
  industry: CompanyIndustry | null;
}

/** `A`, `A and B`, `A, B and C`. */
function listOf(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * Which committees the member who made a trade sits on, and whether one of
 * them covers the industry of the company traded.
 *
 * Context, not a finding: it states two public facts side by side and says
 * where each comes from. Seats are *current* seats, which the footnote says,
 * because an older trade may predate them. Renders nothing until both lookups
 * settle, and nothing at all when the member cannot be placed.
 */
export function CommitteeContext({ signal }: { signal: Signal }) {
  const c = useTheme();
  const styles = useStyles();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const traderName = signal.trade?.traderName ?? null;
  const ticker = signal.ticker ?? null;

  useEffect(() => {
    if (!traderName) return;
    const controller = new AbortController();
    setLoaded(null);

    Promise.all([
      committeeSeatsFor(traderName, controller.signal),
      ticker ? loadCompanyIndustry(ticker, controller.signal).catch(() => null) : Promise.resolve(null),
    ])
      .then(([member, industry]) => {
        if (controller.signal.aborted || !member || member.seats.length === 0) return;
        setLoaded({ member: member.name, seats: member.seats, industry });
      })
      .catch((err) => {
        if (!isAbort(err)) console.warn('[filing] committee context unavailable:', err);
      });

    return () => controller.abort();
  }, [traderName, ticker]);

  if (!loaded) return null;

  const industry = industryForSic(loaded.industry?.sic);
  const overlap = overlappingSeats(loaded.seats, industry);
  const company = loaded.industry?.name ?? ticker ?? 'the company';

  return (
    <View>
      <Text style={styles.section}>Committees</Text>
      <View style={styles.card}>
        {overlap.length > 0 && industry && loaded.industry ? (
          <View
            style={styles.overlap}
            accessible
            accessibilityLabel={`Committee overlap. ${loaded.member} sits on ${listOf(overlap.map(seatLabel))}. That committee's subject area includes ${industry}. SEC files ${company} under ${loaded.industry.sicDescription}.`}
          >
            <Ionicons name="git-merge-outline" size={18} color={c.accent} />
            <Text style={styles.overlapText}>
              Sits on <Text style={styles.strong}>{listOf(overlap.map(seatLabel))}</Text>, whose subject area includes{' '}
              {industry}. SEC files {company} under {loaded.industry.sicDescription || `industry code ${loaded.industry.sic}`}.
            </Text>
          </View>
        ) : null}

        {loaded.seats.map((seat, i) => (
          <View key={seat.code} style={[styles.seat, (i > 0 || overlap.length > 0) && styles.rule]}>
            <Text style={styles.seatName}>{seatLabel(seat)}</Text>
            {seat.subcommittees.length > 0 ? (
              <Text style={styles.seatSubs}>
                {seat.subcommittees.map((s) => (s.title ? `${s.name} (${s.title})` : s.name)).join(' · ')}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <Text style={styles.foot}>
        Current committee seats, from the @unitedstates congress-legislators project, which may differ from the seats
        held on the trade date. Industry from SEC EDGAR. A subject-area match is context, not evidence of anything.
      </Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  // Matches the filing screen's own section labels ("Measured").
  section: {
    ...type.caption,
    fontFamily: font.semibold,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: c.textSubtle,
    marginBottom: space.sm,
    marginHorizontal: 2,
  },
  card: {
    backgroundColor: c.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
  },
  overlap: {
    flexDirection: 'row',
    gap: space.sm,
    paddingVertical: space.md,
    alignItems: 'flex-start',
  },
  overlapText: {
    ...type.bodyTight,
    color: c.text,
    flex: 1,
  },
  strong: {
    fontFamily: font.semibold,
  },
  seat: {
    paddingVertical: space.sm,
    gap: 1,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
  },
  seatName: {
    ...type.bodyTight,
    color: c.text,
  },
  seatSubs: {
    ...type.caption,
    color: c.textMuted,
  },
  foot: {
    ...type.caption,
    color: c.textSubtle,
    marginTop: space.xs,
  },
}));
