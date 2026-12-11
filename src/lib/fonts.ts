// Plus Jakarta Sans for text and figures (tabular numbers via CSS). next/font downloads it at
// build time and serves it from the site itself, so visitors never connect to Google.
import { Plus_Jakarta_Sans } from "next/font/google";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-app",
  display: "swap",
});

export const fontVariables = jakarta.variable;
