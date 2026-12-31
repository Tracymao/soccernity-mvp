// An image with a second file for the dark theme (Decision Log #1048): the two-colour navy-and-green icons and
// the logo mark, whose navy would vanish on a dark page. One-colour navy icons use the .sn-ink-icon class.
import type { ImgHTMLAttributes } from "react";
import { useResolvedTheme } from "../../lib/themePref";

interface Props extends ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  /** Used instead of src in dark. Omit for an image that needs no swap. */
  darkSrc?: string;
}

export default function ThemedImg({ src, darkSrc, alt = "", ...rest }: Props) {
  const theme = useResolvedTheme();
  return <img {...rest} alt={alt} src={theme === "dark" && darkSrc ? darkSrc : src} />;
}
