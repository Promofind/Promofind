import { useDocumentMeta } from '../components/ui';

// Les mentions entre crochets doivent être complétées avant la mise en ligne. Rien n'est inventé.
const pages: Record<string, { title: string; body: string[] }> = {
  'a-propos': {
    title: 'Notre méthode',
    body: [
      'PromoFind est une plateforme de découverte. Nous ne vendons aucun produit : chaque achat se fait chez la marque ou l’enseigne.',
      'Deux espaces distincts. Les vitrines présentent des marques indépendantes sélectionnées, dans leur propre univers visuel. Les classiques présentent des produits connus de grandes enseignes, de façon uniforme.',
      'Les pépites sont une sélection éditoriale : un produit peut être choisi pour sa qualité ou son style, sans être en promotion.',
      'Vérification des prix. Les prix proviennent de sources autorisées : flux produits des réseaux d’affiliation, données transmises par les marques partenaires, ou contrôle manuel documenté par une preuve. Chaque prix affiche sa date de vérification.',
      'Prix barrés. Une réduction n’est affichée que si elle est justifiée : le prix barré correspond au prix le plus bas relevé dans les 30 jours précédant la réduction, ou à un prix de référence officiel du vendeur. Sans historique suffisant, aucune réduction n’est affichée.',
      'Liens affiliés et contenus sponsorisés. Certains liens sont affiliés : PromoFind peut percevoir une commission si vous achetez, sans surcoût pour vous. Cela n’influence ni la sélection des vitrines ni l’affichage des prix. Les contenus payés par un annonceur portent la mention « Sponsorisé ».',
      'Critères de référencement. Les marques indépendantes sont sélectionnées pour leur originalité, la réalité de leurs produits et la vérifiabilité de leurs informations. L’ordre des vitrines mises en avant est éditorial, ou lié à une mise en avant commerciale signalée comme telle.',
    ],
  },
  'mentions-legales': {
    title: 'Mentions légales',
    body: [
      'Éditeur du site : Joséphine Basuebabu, personne physique, 33 rue Joseph Cruchon, 33380 Biganos, France. Activité en cours d’immatriculation. Contact : contact@promofind.fr.',
      'Directeur de la publication : Joséphine Basuebabu.',
      'Hébergement du site : Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, États-Unis (cloudflare.com). Base de données : Supabase, Inc. (supabase.com), données hébergées dans l’Union européenne (Irlande).',
      'Propriété intellectuelle : les marques, logos et photographies présentés appartiennent à leurs titulaires respectifs et sont utilisés avec leur autorisation ou dans le cadre des programmes d’affiliation qui le permettent.',
    ],
  },
  confidentialite: {
    title: 'Politique de confidentialité',
    body: [
      'Responsable du traitement : Joséphine Basuebabu, 33 rue Joseph Cruchon, 33380 Biganos, France, contact@promofind.fr.',
      'Données collectées : les informations saisies dans le formulaire « Vous êtes une marque ? » (nom de la marque, site, contact). Finalité : étudier la demande et y répondre. Base légale : votre consentement et les mesures précontractuelles. Durée de conservation : 3 ans après le dernier contact.',
      'Statistiques de fréquentation : PromoFind enregistre des événements anonymes (page vue, clic vers un vendeur) sans cookie et sans identifiant personnel, afin de mesurer l’intérêt pour les vitrines et produits.',
      'Destinataires : seules les personnes habilitées de PromoFind. Sous-traitants techniques : Supabase (base de données), Cloudflare (hébergement).',
      'Vos droits : accès, rectification, effacement, opposition, limitation et portabilité, en écrivant à contact@promofind.fr. Vous pouvez saisir la CNIL (cnil.fr).',
    ],
  },
  cookies: {
    title: 'Cookies',
    body: [
      'Le site PromoFind ne dépose pas de cookie publicitaire ni de traceur tiers sur votre navigateur.',
      'Vos favoris sont enregistrés dans le stockage local de votre navigateur, uniquement quand vous touchez le cœur d’une pièce. Ils ne sont pas envoyés à PromoFind en tant que liste et disparaissent si vous effacez les données du site.',
      'L’espace d’administration, réservé à l’équipe, utilise aussi un stockage local nécessaire à la connexion.',
      'Lorsque vous cliquez vers un vendeur, celui-ci ou son réseau d’affiliation peut déposer ses propres cookies sur son site, selon sa propre politique, que nous vous invitons à consulter.',
    ],
  },
  cgu: {
    title: "Conditions d'utilisation",
    body: [
      'PromoFind présente des marques, des produits et des prix à titre informatif. Les prix et la disponibilité sont ceux relevés à la date indiquée et peuvent avoir changé depuis : seul le prix affiché par le vendeur au moment de l’achat fait foi.',
      'Les achats sont conclus directement avec le vendeur, selon ses propres conditions de vente.',
      'Pour signaler une erreur de prix ou un contenu à corriger : contact@promofind.fr.',
    ],
  },
};

export default function Legal({ page }: { page: string }) {
  const p = pages[page];
  useDocumentMeta(p.title);
  return (
    <div className="container-pf max-w-3xl py-12 sm:py-16">
      <h1 className="font-display text-5xl">{p.title}</h1>
      <div className="mt-8 space-y-5 leading-relaxed text-ink-soft">{p.body.map((t, i) => <p key={i}>{t}</p>)}</div>
    </div>
  );
}
