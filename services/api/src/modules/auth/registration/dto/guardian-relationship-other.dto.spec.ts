import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ChangeGuardianEmailDto } from '../../guardian-consent/dto/change-guardian-email.dto';
import {
  RELATIONSHIP_OTHER_CHARACTERS_MESSAGE,
  RELATIONSHIP_OTHER_FORBIDDEN_MESSAGE,
  RELATIONSHIP_OTHER_LENGTH_MESSAGE,
  RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE,
  RELATIONSHIP_OTHER_REQUIRED_MESSAGE,
  buildStoredGuardianRelationship,
} from '../constants/guardian-relationship.util';
import { GuardianDetailsDto } from './guardian-details.dto';

// CH-H41: the same rules on both DTOs, validated the way the global pipe in
// main.ts does (transform + whitelist + forbidNonWhitelisted).
const BASE = { name: 'Sam Example', email: 'guardian@example.com' };

async function check<T extends object>(cls: new () => T, plain: object) {
  const dto = plainToInstance(cls, plain);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  const messages = errors.flatMap((e) => Object.values(e.constraints ?? {}));
  return { dto, messages };
}

describe.each([
  ['GuardianDetailsDto', GuardianDetailsDto],
  ['ChangeGuardianEmailDto', ChangeGuardianEmailDto],
] as const)('%s relationshipOther (CH-H41)', (_name, cls) => {
  it('accepts Other with text, trims it, and the stored value is `Other: aunt`', async () => {
    const { dto, messages } = await check(cls as new () => GuardianDetailsDto, {
      ...BASE,
      relationship: 'Other',
      relationshipOther: '  aunt ',
    });
    expect(messages).toEqual([]);
    expect(dto.relationshipOther).toBe('aunt');
    expect(buildStoredGuardianRelationship(dto.relationship, dto.relationshipOther)).toBe('Other: aunt');
  });

  it('accepts apostrophes, hyphens and spaces', async () => {
    for (const text of ["mum's partner", 'step-dad', 'older sister']) {
      const { messages } = await check(cls as new () => GuardianDetailsDto, {
        ...BASE,
        relationship: 'Other',
        relationshipOther: text,
      });
      expect(messages).toEqual([]);
    }
  });

  it('rejects Other with no text, or blank text', async () => {
    for (const body of [{ relationship: 'Other' }, { relationship: 'Other', relationshipOther: '   ' }, { relationship: 'Other', relationshipOther: null }]) {
      const { messages } = await check(cls as new () => GuardianDetailsDto, { ...BASE, ...body });
      expect(messages).toEqual([RELATIONSHIP_OTHER_REQUIRED_MESSAGE]);
    }
  });

  it('rejects text with any other option, and an empty string', async () => {
    for (const relationship of ['Parent', 'Legal Guardian', 'Grandparent']) {
      for (const relationshipOther of ['aunt', '']) {
        const { messages } = await check(cls as new () => GuardianDetailsDto, { ...BASE, relationship, relationshipOther });
        expect(messages).toEqual([RELATIONSHIP_OTHER_FORBIDDEN_MESSAGE]);
      }
    }
  });

  it('accepts a fixed option with the field absent or null', async () => {
    for (const extra of [{}, { relationshipOther: null }]) {
      const { messages } = await check(cls as new () => GuardianDetailsDto, { ...BASE, relationship: 'Parent', ...extra });
      expect(messages).toEqual([]);
    }
  });

  it('rejects digits, links, @ and other symbols', async () => {
    for (const text of ['aunt2', 'me@example.com', 'example.com', '<script>', 'aunt!', 'aunt;uncle']) {
      const { messages } = await check(cls as new () => GuardianDetailsDto, {
        ...BASE,
        relationship: 'Other',
        relationshipOther: text,
      });
      expect(messages).toEqual([RELATIONSHIP_OTHER_CHARACTERS_MESSAGE]);
    }
  });

  it('rejects text under 2 or over 40 characters after trimming', async () => {
    for (const text of ['a', ' a ', 'a'.repeat(41)]) {
      const { messages } = await check(cls as new () => GuardianDetailsDto, {
        ...BASE,
        relationship: 'Other',
        relationshipOther: text,
      });
      expect(messages).toEqual([RELATIONSHIP_OTHER_LENGTH_MESSAGE]);
    }
    const ok = await check(cls as new () => GuardianDetailsDto, {
      ...BASE,
      relationship: 'Other',
      relationshipOther: ` ${'a'.repeat(40)} `,
    });
    expect(ok.messages).toEqual([]);
  });

  it('rejects what the username profanity, reserved-word and contact-detail rules reject, with one generic message', async () => {
    for (const text of ['fuck', 'admin', 'staff', 'soccernity', 'gmail', 'whatsapp']) {
      const { messages } = await check(cls as new () => GuardianDetailsDto, {
        ...BASE,
        relationship: 'Other',
        relationshipOther: text,
      });
      expect(messages).toEqual([RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE]);
    }
  });

  it('accepts ordinary relationship words the blocklists must not trip on', async () => {
    for (const text of [
      'aunt', 'uncle', 'older sister', 'older brother', 'family friend', 'step-dad', 'stepmother', 'godmother',
      'foster carer', "mum's partner", 'cousin', 'coach', 'teacher', 'neighbour', 'social worker', 'carer',
      'brother-in-law', 'guardian', 'big sister', 'grandad', 'nan', 'auntie', 'classmate', 'assistant',
    ]) {
      const { messages } = await check(cls as new () => GuardianDetailsDto, {
        ...BASE,
        relationship: 'Other',
        relationshipOther: text,
      });
      expect({ text, messages }).toEqual({ text, messages: [] });
    }
  });

  it('still refuses a relationship outside the four options', async () => {
    const { messages } = await check(cls as new () => GuardianDetailsDto, { ...BASE, relationship: 'Aunt' });
    expect(messages.length).toBeGreaterThan(0);
  });
});
