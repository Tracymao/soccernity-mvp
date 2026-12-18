import { Prisma } from '@prisma/client';

// Does a Contact Us enquiry concern a child? ONE rule, used by the escalation (which sets Report.concernsMinor), by the
// admin enquiry inbox (which keeps such an enquiry from an admin who is not child-safety vetted) and by the report
// gate (a report made from an enquiry). An enquiry concerns a child when
//   * its own category says so (CONTACT_CATEGORIES_CONCERNING_A_MINOR: no category does today, the form has no
//     "concerning a child" option; a category added later that does goes in the list and nothing else changes), or
//   * the person it is linked to (the signed-in sender, ContactEnquiry.userId) is under 18 (User.isMinor).
// What the sender typed in the message is never read. A guest's enquiry has no linked person, so only the category or
// an admin's own judgment at escalation (concernsMinor ticked) can mark it.
export const CONTACT_CATEGORIES_CONCERNING_A_MINOR: readonly string[] = [];

export function enquiryConcernsMinor(enquiry: { category: string; user: { isMinor: boolean } | null }): boolean {
  return CONTACT_CATEGORIES_CONCERNING_A_MINOR.includes(enquiry.category) || enquiry.user?.isMinor === true;
}

// The same rule as a Prisma filter on ContactEnquiry, for lists and searches: the enquiries that do NOT concern a child
// (the ones an admin who is not child-safety vetted may see). Written as explicit positives (no linked person, or an
// adult; not escalated, or escalated into a report that does not concern a minor; a category that does not say so)
// rather than as a NOT around the child test, so a row with no linked person or no escalation is never dropped by SQL's
// three-valued logic.
export const ENQUIRY_NOT_ABOUT_A_CHILD_WHERE: Prisma.ContactEnquiryWhereInput = {
  AND: [
    { category: { notIn: [...CONTACT_CATEGORIES_CONCERNING_A_MINOR] } },
    { OR: [{ userId: null }, { user: { is: { isMinor: false } } }] },
    { OR: [{ escalatedReportId: null }, { escalatedReport: { is: { concernsMinor: false } } }] },
  ],
};
