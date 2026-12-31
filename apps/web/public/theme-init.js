/* Sets <html data-theme="light|dark"> before the first paint (Decision Log #1048).
 * Loaded from index.html as a plain file because the site's policy allows scripts from 'self' only.
 * The key and the rule are the same as src/lib/themePref.ts (themePref.test.ts runs this file). */
(function () {
  var choice = null;
  try {
    choice = window.localStorage.getItem("soccernity.theme.v1");
  } catch (e) {
    /* storage blocked: follow the device */
  }
  var dark = choice === "dark";
  if (choice !== "dark" && choice !== "light") {
    try {
      dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch (e) {
      /* no matchMedia: light */
    }
  }
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
})();
