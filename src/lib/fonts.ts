// Geist (text) and Geist Mono (figures), self-hosted through next/font/local (no network at build time).
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";

export const fontVariables = `${GeistSans.variable} ${GeistMono.variable}`;
