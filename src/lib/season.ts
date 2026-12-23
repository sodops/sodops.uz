/** The browser tab icon changes with the season; the other icon files stay on the winter one. */
export function seasonFavicon(date: Date): string {
  const season = ['', '-spring', '-summer', '-autumn'][Math.floor(((date.getUTCMonth() + 1) % 12) / 3)];
  return `/favicon${season}.svg`;
}
