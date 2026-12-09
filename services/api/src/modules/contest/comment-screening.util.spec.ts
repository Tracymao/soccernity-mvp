import { commentContainsBlockedWord, commentPassesScreening, commentWords } from './comment-screening.util';
import { commentCountsForContest } from './contest-engagement.util';

// CH-H51: comment screening v1. Invented comments only.
describe('comment screening v1', () => {
  it.each([
    'Great goal, lovely strike!',
    'I grew up near Scunthorpe, class finish',
    'Penistone Road is where we train',
    'A proper Cockney banter session',
    'Dickson scored again',
    'Nazir with the assist',
    'Analysis of the corner routine',
    'He is a classic assassin in the box',
    'niggling injury but he played on',
    'Typical Sussex weather',
    '12 goals in 5 games',
    'Soccernity team help me, you all',
  ])('passes ordinary text: %s', (text) => {
    expect(commentPassesScreening(text)).toBe(true);
    expect(commentCountsForContest(text)).toBe(true);
  });

  it.each([
    'what a load of shit',
    'Shit.',
    'SHIT!!!',
    'sh1t keeper',
    '5hit pass',
    'shít pass',
    'you fucking legend',
    'bitches',
    'absolute wanker',
    'what an asshole',
    'You are a twat',
    'nazi',
    'Nazis',
    'sexy dribble',
    'dickhead',
    'that was shitty',
    'stupid retarded call',
    'N1gger',
  ])('fails a blocked whole word: %s', (text) => {
    expect(commentPassesScreening(text)).toBe(false);
    expect(commentCountsForContest(text)).toBe(false);
  });

  it('matches whole words only: the word must be the blocked word, not contain it', () => {
    expect(commentContainsBlockedWord('Scunthorpe')).toBe(false);
    expect(commentContainsBlockedWord('cunt')).toBe(true);
    expect(commentContainsBlockedWord('the cunt scored')).toBe(true);
    expect(commentContainsBlockedWord('ass')).toBe(true);
    expect(commentContainsBlockedWord('class')).toBe(false);
    expect(commentContainsBlockedWord('cum')).toBe(true);
    expect(commentContainsBlockedWord('cumin')).toBe(false);
  });

  it('is case-insensitive and folds accents and common character swaps', () => {
    expect(commentWords('Shít $hit Cl@ss 5H1T')).toEqual(['shit', 'shit', 'class', '5h1t']);
    expect(commentPassesScreening('SHÍT')).toBe(false);
    expect(commentPassesScreening('$h1t')).toBe(false);
  });

  it('does not apply reserved handle words to comments', () => {
    expect(commentPassesScreening('admin support team official help')).toBe(true);
  });

  it('an empty or digits-only comment passes', () => {
    expect(commentPassesScreening('')).toBe(true);
    expect(commentPassesScreening('5 0 1 3')).toBe(true);
  });
});
