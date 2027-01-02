// The heading of the work area under AdminPageHeader. The header already holds the page's one main heading (h1), so this is an
// h2; it also names the browser tab (adminTitle.ts). The look is the shared `ct-title`, unchanged.
import { useAdminTitle } from "./adminTitle";

export default function SectionTitle({ children }: { children: string }) {
  useAdminTitle(children, "page");
  return <h2 className="ct-title">{children}</h2>;
}
