// What the shell tells the page header (TRN-4D). The header sits in every page and must not read the signed-in role itself (many
// pages render it without a session), so the shell, which already knows the role, passes the one thing the header needs.
import { createContext, useContext } from "react";

export interface AdminChrome {
  /** Draw the search bar. False for a role the search route refuses (the tournament coordinator). */
  showSearch: boolean;
}

export const AdminChromeContext = createContext<AdminChrome>({ showSearch: true });
export const useAdminChrome = (): AdminChrome => useContext(AdminChromeContext);
