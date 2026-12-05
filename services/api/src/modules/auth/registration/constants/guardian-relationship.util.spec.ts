import {
  buildStoredGuardianRelationship,
  normaliseRelationshipOther,
  parseStoredGuardianRelationship,
  RELATIONSHIP_OTHER_CHARACTERS_MESSAGE,
  RELATIONSHIP_OTHER_LENGTH_MESSAGE,
  RELATIONSHIP_OTHER_REQUIRED_MESSAGE,
  relationshipOtherShapeError,
} from './guardian-relationship.util';

// CH-H41.
describe('buildStoredGuardianRelationship', () => {
  it('stores the four fixed options unchanged', () => {
    for (const value of ['Parent', 'Legal Guardian', 'Grandparent']) {
      expect(buildStoredGuardianRelationship(value)).toBe(value);
    }
  });

  it('stores "Other" with typed text as `Other: <text>`, exactly as typed once trimmed', () => {
    expect(buildStoredGuardianRelationship('Other', 'aunt')).toBe('Other: aunt');
    expect(buildStoredGuardianRelationship('Other', '  Older   sister ')).toBe('Other: Older sister');
  });

  it('keeps plain "Other" when no text is given (legacy shape)', () => {
    expect(buildStoredGuardianRelationship('Other')).toBe('Other');
    expect(buildStoredGuardianRelationship('Other', '   ')).toBe('Other');
  });

  it('ignores relationshipOther for any option but Other', () => {
    expect(buildStoredGuardianRelationship('Parent', 'aunt')).toBe('Parent');
  });
});

describe('parseStoredGuardianRelationship', () => {
  it('renders `Other: aunt` as "Aunt", never with the stored prefix', () => {
    expect(parseStoredGuardianRelationship('Other: aunt')).toBe('Aunt');
    expect(parseStoredGuardianRelationship('Other: older sister')).toBe('Older sister');
  });

  it('renders exactly what was typed after the first letter', () => {
    expect(parseStoredGuardianRelationship("Other: mum's partner")).toBe("Mum's partner");
    expect(parseStoredGuardianRelationship('Other: Step-DAD')).toBe('Step-DAD');
  });

  it('capitalises a non-ASCII first letter', () => {
    expect(parseStoredGuardianRelationship('Other: ọmọ ìyá')).toBe('Ọmọ ìyá');
  });

  it('leaves the fixed options and legacy plain "Other" unchanged', () => {
    for (const value of ['Parent', 'Legal Guardian', 'Grandparent', 'Other']) {
      expect(parseStoredGuardianRelationship(value)).toBe(value);
    }
  });

  it('falls back to "Other" for an empty suffix', () => {
    expect(parseStoredGuardianRelationship('Other: ')).toBe('Other');
  });

  it('round-trips build -> parse', () => {
    expect(parseStoredGuardianRelationship(buildStoredGuardianRelationship('Other', 'family friend'))).toBe(
      'Family friend',
    );
  });
});

describe('relationshipOtherShapeError', () => {
  it('accepts plain relationship words', () => {
    for (const ok of ['Aunt', 'older sister', "Mum's partner", 'Step-dad', 'Tía', 'Family friend', 'ab']) {
      expect(relationshipOtherShapeError(normaliseRelationshipOther(ok))).toBeNull();
    }
  });

  it('requires text', () => {
    expect(relationshipOtherShapeError('')).toBe(RELATIONSHIP_OTHER_REQUIRED_MESSAGE);
  });

  it('enforces 2 to 40 characters', () => {
    expect(relationshipOtherShapeError('a')).toBe(RELATIONSHIP_OTHER_LENGTH_MESSAGE);
    expect(relationshipOtherShapeError('a'.repeat(40))).toBeNull();
    expect(relationshipOtherShapeError('a'.repeat(41))).toBe(RELATIONSHIP_OTHER_LENGTH_MESSAGE);
  });

  it('rejects digits, links, @, markup and other symbols', () => {
    for (const bad of ['aunt2', 'a@b', 'see example.com', 'http://x', '<b>aunt</b>', 'aunt!', 'aunt, uncle', '-aunt', "'aunt", 'aunt\nuncle']) {
      expect(relationshipOtherShapeError(bad)).toBe(RELATIONSHIP_OTHER_CHARACTERS_MESSAGE);
    }
  });
});
