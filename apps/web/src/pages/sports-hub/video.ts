// Category labels and filter chips for the Video tab (VideoClips.tsx). A clip's content
// type is its `category`; `type` is only the provider's verification flag.
import type { Highlight } from "../../api/sports";

const LABELS: Record<string, string> = {
  "match-highlights": "Highlights",
  "goal-clip": "Goals",
  "post-match-content": "Post-match",
};

export function categoryLabel(slug: string): string {
  return (
    LABELS[slug] ??
    slug
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
      .join(" ")
  );
}

// The categories present in the data, in the order they first appear.
export function categoriesIn(items: Highlight[]): string[] {
  return [...new Set(items.flatMap((h) => (h.category ? [h.category] : [])))];
}
