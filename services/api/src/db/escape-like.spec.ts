import { escapeLike } from './escape-like';

describe('escapeLike', () => {
  it('puts a backslash before %, _ and the backslash itself', () => {
    expect(escapeLike('50%')).toBe('50\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
    expect(escapeLike('a\\b')).toBe('a\\\\b');
    expect(escapeLike('%_\\')).toBe('\\%\\_\\\\');
  });

  it('leaves other text alone', () => {
    expect(escapeLike('Chelsea FC')).toBe('Chelsea FC');
    expect(escapeLike('')).toBe('');
  });
});
