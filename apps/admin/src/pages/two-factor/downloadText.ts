// Saves text as a file in the browser, for the backup codes. The text is a credential: it goes
// into a short-lived Blob URL that is revoked straight away, never into storage, a server
// request or the console. Returns false when the browser cannot make a file (the codes are
// still on screen to copy or write down).
export function downloadText(filename: string, text: string): boolean {
  try {
    if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) return false;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
