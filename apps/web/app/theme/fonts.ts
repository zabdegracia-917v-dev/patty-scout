import { Bricolage_Grotesque, Rethink_Sans } from 'next/font/google';

/**
 * The web fonts for the APC theme in use, bundled at build time by next/font, so the
 * browser never contacts Google. Each sets the variable `scripts/build-apc-theme.mjs`
 * emits for its family (`--font-<family-slug>`); a family not loaded here falls back to
 * its name, then the system font. Kowloon (AgentBase): Rethink Sans for text, Bricolage
 * Grotesque for page titles. Load another theme's families here when switching to it.
 */
const rethinkSans = Rethink_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-rethink-sans',
});

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-bricolage-grotesque',
});

/** Class names that define the font variables; put them on `<html>`. */
export const themeFontClasses = `${rethinkSans.variable} ${bricolageGrotesque.variable}`;
