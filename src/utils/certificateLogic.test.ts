import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectParticipantDuplicates,
  escapeLikePattern,
  extractSequenceNumber,
  formatCertificateCode,
  interpolateTemplateText,
  parseCsvRows,
  parseStudentLookupInput,
  slugifyEventName,
} from './certificateLogic';

test('formatCertificateCode generates standardized zero-padded codes', () => {
  assert.equal(formatCertificateCode('SBC-2026', 'PART', 1), 'SBC-2026-PART-0001');
  assert.equal(formatCertificateCode('sbc-2026', 'vol', 42), 'SBC-2026-VOL-0042');
  assert.equal(formatCertificateCode('SBC-2026', 'WIN', 1205), 'SBC-2026-WIN-1205');
});

test('interpolateTemplateText replaces all dynamic placeholders accurately', () => {
  const template =
    'Awarded to {{recipient_name}} ({{designation}}) for {{certificate_type}} at {{event_name}} on {{event_date}}. ID: {{certificate_id}} Issued: {{issue_date}} by {{organizer_name}}.';
  const result = interpolateTemplateText(template, {
    recipient_name: 'Ayesha Siddiqui',
    certificate_id: 'SBC-2026-PART-0001',
    event_name: 'SiBACom 2026',
    event_date: '2026-04-15',
    issue_date: '2026-04-20',
    certificate_type: 'Certificate of Participation',
    organizer_name: 'Sukkur IBA University',
    designation: 'Finalist',
  });
  assert.equal(
    result,
    'Awarded to Ayesha Siddiqui (Finalist) for Certificate of Participation at SiBACom 2026 on 2026-04-15. ID: SBC-2026-PART-0001 Issued: 2026-04-20 by Sukkur IBA University.',
  );
});

test('parseCsvRows parses quoted fields and normalizes column headers', () => {
  const csv = [
    'Full Name,Email Address,Registration ID,Category,Designation',
    '"Khan, Bilal",bilal@iba-suk.edu.pk,SIB-101,PART,Delegate',
    'Sana Mir,sana@iba-suk.edu.pk,SIB-102,WIN,First Position',
  ].join('\n');

  const parsed = parseCsvRows(csv);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].full_name, 'Khan, Bilal');
  assert.equal(parsed[0].registration_id, 'SIB-101');
  assert.equal(parsed[1].category, 'WIN');
});

test('detectParticipantDuplicates flags DB duplicates and in-batch duplicates', () => {
  const existing = [
    {
      id: 1,
      fullName: 'Bilal Khan',
      email: 'bilal@iba-suk.edu.pk',
      registrationId: 'SIB-101',
    },
  ];
  const incoming = [
    {
      fullName: 'Bilal Khan',
      email: 'bilal@iba-suk.edu.pk',
      registrationId: 'SIB-101',
      categoryCode: 'PART',
      participationStatus: 'completed',
      designation: 'Participant',
    },
    {
      fullName: 'Zara Ahmed',
      email: 'zara@iba-suk.edu.pk',
      registrationId: 'SIB-102',
      categoryCode: 'WIN',
      participationStatus: 'awarded',
      designation: 'Winner',
    },
    {
      fullName: 'Zara Duplicate',
      email: 'zara@iba-suk.edu.pk',
      registrationId: 'SIB-103',
      categoryCode: 'PART',
      participationStatus: 'completed',
      designation: 'Participant',
    },
  ];

  const checked = detectParticipantDuplicates(incoming, existing);
  assert.equal(checked[0].isDuplicate, true);
  assert.equal(checked[1].isDuplicate, false);
  assert.equal(checked[1].isValid, true);
  assert.equal(checked[2].isDuplicate, true);
});

test('slugifyEventName and extractSequenceNumber work reliably', () => {
  assert.equal(slugifyEventName('SiBACom 2026: Annual Tech Summit!'), 'sibacom-2026-annual-tech-summit');
  assert.equal(extractSequenceNumber('SBC-2026-PART-0019'), 19);
});

test('parseStudentLookupInput and escapeLikePattern handle names, reg IDs, and participant IDs', () => {
  assert.equal(escapeLikePattern('100%_test\\name'), '100\\%\\_test\\\\name');

  const byNum = parseStudentLookupInput('  Ayesha   Siddiqui ', '12');
  assert.equal(byNum.nameQuery, 'Ayesha Siddiqui');
  assert.equal(byNum.participantId, 12);

  const byPrefixedPart = parseStudentLookupInput('', 'PART-04');
  assert.equal(byPrefixedPart.participantId, 4);

  const byRegId = parseStudentLookupInput('', 'SIBA-2026-0142');
  assert.equal(byRegId.participantId, null);
  assert.equal(byRegId.registrationIdQuery, 'SIBA-2026-0142');
});

