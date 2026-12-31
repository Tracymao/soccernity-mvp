// The logo mark. The light file has navy drawn in, which would vanish on a dark surface, so dark has its own file.
import lightMark from "../../assets/icons/logo-mark.svg";
import darkMark from "../../assets/icons/dark/logo-mark.svg";
import { useResolvedTheme } from "../../lib/themePref";

export default function LogoMark({ className }: { className: string }) {
  return <img src={useResolvedTheme() === "dark" ? darkMark : lightMark} alt="" className={className} />;
}
