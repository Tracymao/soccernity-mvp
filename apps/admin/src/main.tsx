import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initThemePreference } from "./lib/themePref";
import { initAdminSessionChannel } from "./lib/adminSession";
// Self-hosted Montserrat (latin subset), the four weights the Admin Shell design uses.
// Replaces the Google Fonts <link> that used to be in index.html, so the strict
// static-site CSP needs no fonts.googleapis.com / fonts.gstatic.com allowance.
import "@fontsource/montserrat/latin-400.css";
import "@fontsource/montserrat/latin-500.css";
import "@fontsource/montserrat/latin-600.css";
import "@fontsource/montserrat/latin-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@soccernity/shared/src/tokens/foundations.css";
import "./styles/global.css";
import "./styles/dark.css";

// Sets --sn-* CSS custom properties from @soccernity/shared's design tokens, light or dark
// (the choice on Admin Profile, else the device). See src/theme/adminTheme.ts;
// public/theme-init.js has already set data-theme, so the first paint matches.
initThemePreference();

// Listen for token hand-offs and sign-outs from other tabs as early as possible (B-247).
initAdminSessionChannel();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
