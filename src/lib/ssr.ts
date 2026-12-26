// Texte envoyé par le serveur (worker/index.ts) pour la première page ouverte.
// On le garde visible pendant le chargement, au lieu d'un écran « Chargement » identique sur toutes les pages :
// sinon Google peut voir des dizaines de pages pareilles et les prendre pour des doublons.
const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
const root = typeof document !== 'undefined' ? document.getElementById('root') : null;

export const ssr = {
  path: typeof location !== 'undefined' ? norm(location.pathname) : '',
  html: root?.querySelector('main') ? root.innerHTML : '',
  // Titre et description du serveur : ce sont ceux que Google doit garder pour cette adresse
  title: typeof document !== 'undefined' ? document.title : '',
};

/** Vrai tant que le visiteur est encore sur la page qu'il a ouverte en arrivant sur le site. */
export const onFirstPage = (pathname: string) => !!ssr.path && norm(pathname) === ssr.path;

/** Après une navigation dans le site, le texte du serveur ne correspond plus : on l'oublie. */
export function forgetFirstPage(pathname: string) {
  if (!onFirstPage(pathname)) { ssr.path = ''; ssr.html = ''; }
}
