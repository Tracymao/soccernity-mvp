// The root route's element: reads the deepest route's own name (`handle.title`, app/router.tsx) for RootLayout.
import { useMatches } from "react-router";
import type { PageRouteHandle } from "../lib/pageTitle";
import RootLayout from "./RootLayout";

export default function TitledRootLayout() {
  const routeTitle = useMatches()
    .map((match) => match.handle as PageRouteHandle | undefined)
    .reduce<string | null>((title, handle) => (handle ? handle.title : title), null);
  return <RootLayout routeTitle={routeTitle} />;
}
