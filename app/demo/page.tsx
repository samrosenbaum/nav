import { NavApp } from "../nav-app";

export const metadata = { title: "NAV demo · New At Vercel" };

/** Self-contained demo: V's digest pre-loaded, game state in the browser. No Redis or model calls. */
export default function Demo() {
  return <NavApp demo />;
}
