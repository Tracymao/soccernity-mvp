import { ADMIN_ROLE_EMAIL_DETAILS } from '../../../admin-staff-roles/admin-staff-roles.constants';
import { indefiniteArticle } from './indefinite-article.util';

describe('indefiniteArticle', () => {
  it.each([
    ['editor', 'an'],
    ['moderator', 'a'],
    ['super admin', 'a'],
    ['admin', 'an'],
    ['tournament coordinator', 'a'],
  ])('%s -> %s', (label, article) => {
    expect(indefiniteArticle(label)).toBe(article);
  });

  it('covers every shipped role label', () => {
    for (const d of Object.values(ADMIN_ROLE_EMAIL_DETAILS)) {
      expect(['a', 'an']).toContain(indefiniteArticle(d.label));
    }
  });
});
