export type AnnonceCategory = 'Relaxant' | 'Drainage' | 'Sportif' | 'Prénatal' | 'Domicile';
export type ServiceMode = 'Studio Privé' | 'À Domicile' | 'Studio & Domicile';
export type ImageKey = 'argan' | 'drainage' | 'sportif' | 'hero';

export interface Annonce {
  id: string;
  title: string;
  category: AnnonceCategory;
  description: string;
  benefits: string[];
  durationMinutes: number;
  priceMad: number;
  neighborhood: string;
  serviceMode: ServiceMode;
  imageKey: ImageKey;
  published: boolean;
  featured: boolean;
  womenOnlyNotice: string;
  authorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isDefaultShowcase?: boolean;
}

export interface AnnonceFormInput {
  title: string;
  category: AnnonceCategory;
  description: string;
  benefits: string[];
  durationMinutes: number;
  priceMad: number;
  neighborhood: string;
  serviceMode: ServiceMode;
  imageKey: ImageKey;
  published: boolean;
  featured: boolean;
  womenOnlyNotice: string;
}

export const ANNONCE_LIMITS = {
  TITLE_MIN: 4,
  TITLE_MAX: 100,
  DESC_MIN: 20,
  DESC_MAX: 1200,
  NEIGHBORHOOD_MIN: 2,
  NEIGHBORHOOD_MAX: 80,
  WOMEN_ONLY_MIN: 5,
  WOMEN_ONLY_MAX: 140,
  BENEFITS_MAX: 6,
  BENEFIT_ITEM_MIN: 2,
  BENEFIT_ITEM_MAX: 120,
  DURATION_MIN: 30,
  DURATION_MAX: 180,
  PRICE_MIN: 150,
  PRICE_MAX: 3000,
} as const;

export const CATEGORIES: AnnonceCategory[] = ['Relaxant', 'Drainage', 'Sportif', 'Prénatal', 'Domicile'];
export const SERVICE_MODES: ServiceMode[] = ['Studio Privé', 'À Domicile', 'Studio & Domicile'];

export const CASABLANCA_NEIGHBORHOODS = [
  'Maârif, Casablanca',
  'Anfa & Ain Diab, Casablanca',
  'Gauthier & Racine, Casablanca',
  'Bourgogne, Casablanca',
  'Californie, Casablanca',
  'Sidi Belyout & Centre, Casablanca',
  'À domicile — Tout Casablanca',
];

export const IMAGE_ASSETS: Record<ImageKey, { src: string; label: string; alt: string }> = {
  argan: {
    src: '/src/assets/images/massage_relaxant_argan_1797454668101.jpg',
    label: 'Huile d’Argan & Pierres Chaudes',
    alt: 'Huile d’argan bio marocaine et pierres chaudes pour massage relaxant femme à Casablanca',
  },
  drainage: {
    src: '/src/assets/images/massage_drainage_lymphatique_1797454668389.jpg',
    label: 'Fleur d’Oranger & Drainage',
    alt: 'Rituel drainage lymphatique et eau de fleur d’oranger pour femmes à Casablanca',
  },
  sportif: {
    src: '/src/assets/images/massage_tonifiant_sportif_1797454668413.jpg',
    label: 'Studio Récupération & Tensions',
    alt: 'Studio calme de massage thérapeutique et récupération musculaire pour femmes à Casablanca',
  },
  hero: {
    src: '/src/assets/images/hero_casablanca_wellness_1797454668386.jpg',
    label: 'Suite Bien-Être Casablanca',
    alt: 'Cabine de massage privée et lumineuse réservée aux femmes à Casablanca',
  },
};

export const HERO_IMAGE = '/src/assets/images/hero_casablanca_wellness_1797454668386.jpg';
export const PRACTITIONER_IMAGE = '/src/assets/images/portrait_praticien_casablanca_1797454668573.jpg';

export const WHATSAPP_DISPLAY = '+212 700 170 411';
export const WHATSAPP_E164 = '212700170411';

export function buildWhatsAppUrl(message: string): string {
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${WHATSAPP_E164}?text=${encoded}`;
}

export function validateAnnonceInput(input: AnnonceFormInput): string | null {
  const title = input.title.trim();
  if (title.length < ANNONCE_LIMITS.TITLE_MIN || title.length > ANNONCE_LIMITS.TITLE_MAX) {
    return `Le titre doit contenir entre ${ANNONCE_LIMITS.TITLE_MIN} et ${ANNONCE_LIMITS.TITLE_MAX} caractères.`;
  }
  const desc = input.description.trim();
  if (desc.length < ANNONCE_LIMITS.DESC_MIN || desc.length > ANNONCE_LIMITS.DESC_MAX) {
    return `La description doit contenir entre ${ANNONCE_LIMITS.DESC_MIN} et ${ANNONCE_LIMITS.DESC_MAX} caractères.`;
  }
  const neighborhood = input.neighborhood.trim();
  if (neighborhood.length < ANNONCE_LIMITS.NEIGHBORHOOD_MIN || neighborhood.length > ANNONCE_LIMITS.NEIGHBORHOOD_MAX) {
    return `Le quartier doit contenir entre ${ANNONCE_LIMITS.NEIGHBORHOOD_MIN} et ${ANNONCE_LIMITS.NEIGHBORHOOD_MAX} caractères.`;
  }
  const womenNotice = input.womenOnlyNotice.trim();
  if (womenNotice.length < ANNONCE_LIMITS.WOMEN_ONLY_MIN || womenNotice.length > ANNONCE_LIMITS.WOMEN_ONLY_MAX) {
    return `La mention d'exclusivité doit contenir entre ${ANNONCE_LIMITS.WOMEN_ONLY_MIN} et ${ANNONCE_LIMITS.WOMEN_ONLY_MAX} caractères.`;
  }
  if (
    Number.isNaN(input.durationMinutes) ||
    input.durationMinutes < ANNONCE_LIMITS.DURATION_MIN ||
    input.durationMinutes > ANNONCE_LIMITS.DURATION_MAX
  ) {
    return `La durée doit être comprise entre ${ANNONCE_LIMITS.DURATION_MIN} et ${ANNONCE_LIMITS.DURATION_MAX} minutes.`;
  }
  if (
    Number.isNaN(input.priceMad) ||
    input.priceMad < ANNONCE_LIMITS.PRICE_MIN ||
    input.priceMad > ANNONCE_LIMITS.PRICE_MAX
  ) {
    return `Le tarif doit être compris entre ${ANNONCE_LIMITS.PRICE_MIN} et ${ANNONCE_LIMITS.PRICE_MAX} MAD.`;
  }
  if (input.benefits.length > ANNONCE_LIMITS.BENEFITS_MAX) {
    return `Maximum ${ANNONCE_LIMITS.BENEFITS_MAX} points forts autorisés.`;
  }
  for (const b of input.benefits) {
    if (b.trim().length < ANNONCE_LIMITS.BENEFIT_ITEM_MIN || b.trim().length > ANNONCE_LIMITS.BENEFIT_ITEM_MAX) {
      return `Chaque point fort doit contenir entre ${ANNONCE_LIMITS.BENEFIT_ITEM_MIN} et ${ANNONCE_LIMITS.BENEFIT_ITEM_MAX} caractères.`;
    }
  }
  return null;
}

export const DEFAULT_SHOWCASE_ANNONCES: Annonce[] = [
  {
    id: 'showcase-relaxant-argan',
    title: 'Rituel Relaxant à l’Huile d’Argan Pure',
    category: 'Relaxant',
    description:
      'Un massage enveloppant de tout le corps pratiqué avec une huile d’argan tiède pressée à froid, spécialement conçu pour apaiser la fatigue nerveuse, relâcher les trapèzes et restaurer un sommeil profond.',
    benefits: [
      'Huile d’argan bio chauffée à la fleur d’oranger',
      'Relâchement progressif des tensions cervicales et lombaires',
      'Linge frais stérilisé à usage unique et musique douce',
    ],
    durationMinutes: 60,
    priceMad: 400,
    neighborhood: 'Maârif & Gauthier, Casablanca',
    serviceMode: 'Studio & Domicile',
    imageKey: 'argan',
    published: true,
    featured: true,
    womenOnlyNotice: 'Réservé exclusivement aux femmes · Cadre discret',
    authorUid: 'showcase',
    isDefaultShowcase: true,
  },
  {
    id: 'showcase-drainage-casablanca',
    title: 'Drainage Lymphatique Doux & Jambes Légères',
    category: 'Drainage',
    description:
      'Protocole manuel rythmé et sans douleur qui stimule la circulation lymphatique, réduit la rétention d’eau et affine la silhouette tout en procurant une sensation immédiate de légèreté.',
    benefits: [
      'Réduction visible des gonflements et jambes lourdes',
      'Gestes doux adaptés aux peaux sensibles',
      'Conseils d’hydratation post-séance offerts',
    ],
    durationMinutes: 60,
    priceMad: 450,
    neighborhood: 'Anfa & Ain Diab, Casablanca',
    serviceMode: 'Studio & Domicile',
    imageKey: 'drainage',
    published: true,
    featured: true,
    womenOnlyNotice: 'Exclusivement pour femmes · Hygiène médicale',
    authorUid: 'showcase',
    isDefaultShowcase: true,
  },
  {
    id: 'showcase-deep-tissue-dos',
    title: 'Massage Décontracturant Dos, Nuque & Récupération',
    category: 'Sportif',
    description:
      'Soin ciblé destiné aux femmes actives ou sportives souffrant de raideurs musculaires, posture de bureau prolongée ou fatigue physique. Pression ajustée en permanence selon votre confort.',
    benefits: [
      'Travail précis sur les contractures dorsales et épaules',
      'Étirements passifs doux pour libérer la mobilité',
      'Baume apaisant au romarin et à l’eucalyptus',
    ],
    durationMinutes: 75,
    priceMad: 500,
    neighborhood: 'Racine & Bourgogne, Casablanca',
    serviceMode: 'Studio Privé',
    imageKey: 'sportif',
    published: true,
    featured: false,
    womenOnlyNotice: 'Séance privée 100 % féminine sur rendez-vous',
    authorUid: 'showcase',
    isDefaultShowcase: true,
  },
  {
    id: 'showcase-domicile-casablanca',
    title: 'Séance Bien-Être Complète à Votre Domicile',
    category: 'Domicile',
    description:
      'Le confort d’un soin professionnel directement chez vous à Casablanca avec table de massage pliante, draps propres en coton, huiles naturelles et ambiance calme sans avoir à vous déplacer.',
    benefits: [
      'Table professionnelle et linge propre fournis',
      'Ponctualité garantie dans tout Casablanca',
      'Respect total de votre intimité et de votre foyer',
    ],
    durationMinutes: 90,
    priceMad: 600,
    neighborhood: 'À domicile — Tout Casablanca',
    serviceMode: 'À Domicile',
    imageKey: 'hero',
    published: true,
    featured: true,
    womenOnlyNotice: 'Déplacement réservé exclusivement aux clientes',
    authorUid: 'showcase',
    isDefaultShowcase: true,
  },
];
