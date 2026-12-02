import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  displayName,
  easternToEpoch,
  nameMatches,
  normalizeFiling,
  officialHandle,
  parseRow,
  postPhrase,
  queryTerm,
  searchTermFor,
  searchTermsFor,
  type OgeRawRow,
} from '../src/providers/officials/oge.ts';

/** Rows as OGE's REST endpoint returned them in October 2026. */
const TRUMP_278T: OgeRawRow = {
  type: "<a href='https://extapps2.oge.gov/201/Presiden.nsf/PAS+Index/2C89623DC721F62585258D430031A32A/$FILE/Donald J. Trump 10.20.2025 278-T.pdf'>278 Transaction</a>",
  name: 'Trump, Donald J',
  agency: 'White House Office',
  title: 'President',
  level: 'n/a',
  docDate: '2025-11-15T04:33:07',
  amended: '',
};

const AMENDED: OgeRawRow = {
  type: "<a href='https://extapps2.oge.gov/201/Presiden.nsf/PAS+Index/024D876AAE518C5085258CEB006E7E2E/$FILE/Donald-J-Trump-08.12.2025-278T(2)%20AMENDED.pdf'>278 Transaction</a> (Amended 08/12/2025)",
  name: 'Trump, Donald J',
  agency: 'White House Office',
  title: 'President',
  docDate: '2025-08-19T16:06:52',
  amended: '2025-08-12T00:00:00',
};

const ON_REQUEST: OgeRawRow = {
  type: "Termination (<a href='https://extapps2.oge.gov/201/Presiden.nsf/201%20Request?OpenForm&Filer=Trump'>Request this Document</a>)",
  name: 'Trump, Ivanka',
  agency: 'White House Office',
  title: 'Assistant to the President',
  docDate: '2021-01-30T04:16:09',
};

const CANDIDATE: OgeRawRow = {
  type: "<a href='https://extapps2.oge.gov/201/Presiden.nsf/PAS+Index/X/$FILE/vance.pdf'>Vice Presidential Candidate</a>",
  name: 'Vance, JD',
  title: 'Vice Presidential Candidate',
  docDate: '2024-10-26T04:00:00',
};

const actor = { handle: 'group:trump', displayName: 'Donald J. Trump' };

describe('OGE names and handles', () => {
  it('keeps the surname recoverable from the handle', () => {
    assert.equal(officialHandle('Trump, Donald J'), 'trump_donald-j');
    assert.equal(officialHandle('Chavez-DeRemer, Lori'), 'chavez-deremer_lori');
    assert.equal(searchTermFor('trump_donald-j'), 'trump');
    // The longest word of a compound surname is the distinctive one.
    assert.equal(searchTermFor('chavez-deremer_lori'), 'deremer');
  });

  it('searches surname and first name before the surname alone', () => {
    // "kennedy" alone matches every Kennedy and any agency named for one.
    assert.deepEqual(searchTermsFor('kennedy_robert-f'), ['kennedy, robert', 'kennedy']);
    // The surname word against the comma, so a hyphen or a space both match.
    assert.deepEqual(searchTermsFor('chavez-deremer_lori'), ['deremer, lori', 'deremer']);
    // No given name on file: only the surname to go on.
    assert.deepEqual(searchTermsFor('cher'), ['cher']);
  });

  it('turns a filed name around for display', () => {
    assert.equal(displayName('Trump, Donald J'), 'Donald J. Trump');
    assert.equal(displayName('Vance, JD'), 'JD Vance');
  });
});

describe('finding an official by what is typed', () => {
  it('matches words in any order, with or without the middle initial', () => {
    assert.ok(nameMatches('Trump, Donald J', 'Donald Trump'));
    assert.ok(nameMatches('Trump, Donald J', 'trump d'));
    assert.ok(nameMatches('Burgum, Douglas J', 'Doug Burgum'));
    assert.ok(nameMatches('Vance, JD', 'JD Vance'));
    assert.ok(!nameMatches('Trump, Ivanka', 'Donald Trump'));
    assert.ok(!nameMatches('Trump, Donald J', ''));
  });

  it('sends OGE the longest word typed', () => {
    assert.equal(queryTerm('Donald Trump'), 'donald');
    assert.equal(queryTerm('Kash Patel'), 'patel');
  });
});

describe('easternToEpoch', () => {
  it('reads OGE stamps as Washington time, daylight saving included', () => {
    assert.equal(easternToEpoch('2025-08-19T16:06:52'), Date.UTC(2025, 7, 19, 20, 6, 52));
    assert.equal(easternToEpoch('2026-01-16T04:00:00'), Date.UTC(2026, 0, 16, 9, 0, 0));
  });

  it('switches on the second Sunday of March and the first of November', () => {
    // 2026: DST from 8 March to 1 November.
    assert.equal(easternToEpoch('2026-03-08T01:00:00'), Date.UTC(2026, 2, 8, 6));
    assert.equal(easternToEpoch('2026-03-08T03:00:00'), Date.UTC(2026, 2, 8, 7));
    assert.equal(easternToEpoch('2026-10-31T12:00:00'), Date.UTC(2026, 9, 31, 16));
    assert.equal(easternToEpoch('2026-11-01T03:00:00'), Date.UTC(2026, 10, 1, 8));
  });

  it('refuses anything that is not a timestamp', () => {
    assert.ok(Number.isNaN(easternToEpoch('yesterday')));
  });
});

describe('postPhrase', () => {
  it('names the post the filing was made in, not the one held now', () => {
    // Ratcliffe filed as Director of National Intelligence in 2020.
    assert.equal(
      postPhrase({ title: 'Director', agency: 'Office of Director of National Intelligence' }),
      'Director, Office of Director of National Intelligence',
    );
    assert.equal(
      postPhrase({ title: 'Secretary', agency: 'Department of The Treasury' }),
      'Secretary, Department of the Treasury',
    );
    assert.equal(postPhrase({ title: 'President', agency: 'White House Office' }), 'President');
  });
});

describe('parseRow', () => {
  it('reads the PDF, the label and the date', () => {
    const f = parseRow(TRUMP_278T)!;
    assert.equal(f.label, '278 Transaction');
    assert.equal(f.title, 'President');
    // Washington time: 4:33am EST is 9:33 UTC.
    assert.equal(f.addedAt, Date.UTC(2025, 10, 15, 9, 33, 7));
    // Spaces in the file name are escaped once, so the link opens.
    assert.ok(f.url!.endsWith('/Donald%20J.%20Trump%2010.20.2025%20278-T.pdf'), f.url!);
  });

  it('does not escape an already escaped name twice', () => {
    const f = parseRow(AMENDED)!;
    assert.ok(f.url!.endsWith('278T(2)%20AMENDED.pdf'), f.url!);
    assert.equal(f.label, '278 Transaction');
    assert.equal(f.amended, true);
  });

  it('leaves a document released only on request without a link', () => {
    const f = parseRow(ON_REQUEST)!;
    assert.equal(f.url, null);
    assert.equal(f.label, 'Termination');
  });

  it('refuses a row with no name or no date', () => {
    assert.equal(parseRow({ ...TRUMP_278T, name: '' }), null);
    assert.equal(parseRow({ ...TRUMP_278T, docDate: undefined }), null);
  });
});

describe('normalizeFiling', () => {
  it('says what was filed, and that the trades are in the PDF', () => {
    const s = normalizeFiling(parseRow(TRUMP_278T)!, actor)!;
    assert.equal(s.source, 'officials');
    assert.equal(s.actor.handle, 'group:trump');
    assert.match(s.text, /^Donald J\. Trump \(President\) filed a periodic transaction report\./);
    assert.deepEqual(s.badges, ['278-T']);
    assert.ok(s.url.includes('$FILE'));
  });

  it('marks an amendment', () => {
    assert.deepEqual(normalizeFiling(parseRow(AMENDED)!, actor)!.badges, ['278-T', 'AMENDED']);
  });

  it('keys a card by its PDF, so a refresh does not duplicate it', () => {
    const a = normalizeFiling(parseRow(TRUMP_278T)!, actor)!;
    const b = normalizeFiling(parseRow({ ...TRUMP_278T })!, actor)!;
    assert.equal(a.id, b.id);
  });

  it('skips what cannot be opened, and a campaign’s candidate report', () => {
    assert.equal(normalizeFiling(parseRow(ON_REQUEST)!, actor), null);
    assert.equal(normalizeFiling(parseRow(CANDIDATE)!, actor), null);
  });
});
