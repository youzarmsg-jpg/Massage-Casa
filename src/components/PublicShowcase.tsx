import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  Annonce,
  AnnonceCategory,
  buildWhatsAppUrl,
  CASABLANCA_NEIGHBORHOODS,
  CATEGORIES,
  DEFAULT_SHOWCASE_ANNONCES,
  HERO_IMAGE,
  IMAGE_ASSETS,
  ImageKey,
  PRACTITIONER_IMAGE,
  WHATSAPP_DISPLAY,
} from '../types/annonce';
import { Navbar } from './Navbar';
import { WhatsAppFloatingButton, WhatsAppOfficialIcon } from './WhatsAppFloatingButton';

function EditorialImage({
  src,
  alt,
  fallbackTitle,
  className = '',
}: {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 to-stone-200 text-[#5C5850] p-6 text-center ${className}`}
      >
        <Sparkles className="w-7 h-7 mb-2 text-[#2F4A3B]" aria-hidden="true" />
        <span className="font-display text-lg font-medium text-[#1C1B18]">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

const CASABLANCA_ZONES = [
  { name: 'Maârif & Twin Center', detail: 'Studio privé calme à proximité immédiate ou déplacement à domicile' },
  { name: 'Anfa & Ain Diab', detail: 'Séances à domicile dans les résidences de la Corniche et Anfa Supérieur' },
  { name: 'Gauthier & Racine', detail: 'Rendez-vous en journée et en soirée après le travail' },
  { name: 'Bourgogne & Oasis', detail: 'Massages relaxants, décontracturants et drainage lymphatique' },
  { name: 'Californie & Bouskoura', detail: 'Déplacement complet avec table de massage et huiles bio fournies' },
  { name: 'Sidi Belyout & Centre', detail: 'Accueil sur rendez-vous confirmé et discrétion assurée' },
];

const FAQ_ITEMS = [
  {
    q: 'Les séances sont-elles réellement réservées exclusivement aux femmes ?',
    a: 'Oui, strictement. Maison Séréna s’adresse uniquement à une clientèle féminine à Casablanca. Chaque séance se déroule dans un climat de respect absolu, de pudeur (drapage complet permanent) et de bienveillance professionnelle.',
  },
  {
    q: 'Comment se déroule une séance à domicile à Casablanca ?',
    a: 'Je me déplace directement chez vous (Maârif, Anfa, Ain Diab, Gauthier, Racine, Californie, etc.) avec tout le matériel nécessaire : table de massage professionnelle confortable, draps propres en coton, serviettes fraîches et huiles naturelles marocaines.',
  },
  {
    q: 'Quels protocoles d’hygiène et d’huiles utilisez-vous ?',
    a: 'Le linge est intégralement changé et lavé à haute température entre chaque cliente, la table est désinfectée avant et après chaque soin, et seules des huiles pures (argan bio, amande douce, fleur d’oranger, romarin) sont appliquées.',
  },
  {
    q: 'Comment réserver un créneau ou poser une question avant de confirmer ?',
    a: 'Il vous suffit de cliquer sur le bouton WhatsApp officiel ou de choisir une prestation ci-dessus pour m’écrire directement au +212 700 170 411. Je vous réponds personnellement pour convenir de l’horaire et du lieu.',
  },
];

export function PublicShowcase({ onOpenAdmin }: { onOpenAdmin: () => void }) {
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'Toutes' | AnnonceCategory>('Toutes');
  const [selectedMode, setSelectedMode] = useState<'Tous' | 'Studio Privé' | 'À Domicile'>('Tous');
  const [activeAnnonce, setActiveAnnonce] = useState<Annonce | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Quick WhatsApp Reservation Form State
  const [clientName, setClientName] = useState('');
  const [clientNeighborhood, setClientNeighborhood] = useState(CASABLANCA_NEIGHBORHOODS[0]);
  const [clientService, setClientService] = useState('Rituel Relaxant à l’Huile d’Argan Pure');
  const [clientSlot, setClientSlot] = useState('Fin d’après-midi (17h – 20h)');
  const [clientLocationMode, setClientLocationMode] = useState<'Studio Privé' | 'À Domicile'>('À Domicile');
  const [formError, setFormError] = useState<string | null>(null);
  const [bookingUrl, setBookingUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function fetchPublishedAnnonces() {
      const path = 'annonces';
      try {
        const q = query(
          collection(db, path),
          where('published', '==', true),
          limit(50)
        );
        const snapshot = await getDocs(q);
        if (!active) return;

        const items: Annonce[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            title: String(data.title || ''),
            category: (data.category as AnnonceCategory) || 'Relaxant',
            description: String(data.description || ''),
            benefits: Array.isArray(data.benefits) ? data.benefits.map(String) : [],
            durationMinutes: Number(data.durationMinutes || 60),
            priceMad: Number(data.priceMad || 400),
            neighborhood: String(data.neighborhood || 'Casablanca'),
            serviceMode: (data.serviceMode as Annonce['serviceMode']) || 'Studio & Domicile',
            imageKey: (data.imageKey as ImageKey) || 'argan',
            published: Boolean(data.published),
            featured: Boolean(data.featured),
            womenOnlyNotice: String(data.womenOnlyNotice || 'Réservé exclusivement aux femmes'),
            authorUid: String(data.authorUid || ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        });

        items.sort((a, b) => Number(b.featured) - Number(a.featured));
        setAnnonces(items.length > 0 ? items : DEFAULT_SHOWCASE_ANNONCES);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          setAnnonces(DEFAULT_SHOWCASE_ANNONCES);
          setLoadError('Affichage du catalogue de référence en attente de synchronisation.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchPublishedAnnonces();
    return () => {
      active = false;
    };
  }, []);

  const filteredAnnonces = useMemo(() => {
    return annonces.filter((item) => {
      const catMatch = selectedCategory === 'Toutes' || item.category === selectedCategory;
      const modeMatch =
        selectedMode === 'Tous' ||
        item.serviceMode === selectedMode ||
        item.serviceMode === 'Studio & Domicile';
      return catMatch && modeMatch;
    });
  }, [annonces, selectedCategory, selectedMode]);

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = clientName.trim();
    if (trimmedName.length < 2) {
      setFormError('Veuillez indiquer votre prénom afin de personnaliser votre message.');
      return;
    }

    const msg = [
      `Bonjour, je m'appelle ${trimmedName}.`,
      `Je souhaite réserver une séance de massage pour femme à Casablanca :`,
      `- Prestation : ${clientService}`,
      `- Lieu souhaité : ${clientLocationMode} (${clientNeighborhood})`,
      `- Créneau préféré : ${clientSlot}`,
      `Merci de me confirmer vos disponibilités.`,
    ].join('\n');

    setBookingUrl(buildWhatsAppUrl(msg));
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C1B18] flex flex-col">
      <Navbar />

      <main className="flex-1">
        {/* HERO SECTION */}
        <section id="accueil" className="border-b border-stone-200">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium tracking-wide text-[#2F4A3B] mb-4">
                  Casablanca · Service exclusivement réservé aux femmes
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold leading-[1.1] tracking-tight text-[#1C1B18] text-balance mb-6">
                  Massages thérapeutiques et détente sur mesure pour femmes à Casablanca
                </h1>
                <p className="text-base sm:text-lg text-[#5C5850] leading-relaxed mb-8 max-w-xl">
                  Praticien marocain diplômé et spécialisé dans le bien-être féminin. Profitez d’une
                  séance apaisante, respectueuse et confidentielle en studio privé ou directement à
                  votre domicile à Maârif, Anfa, Ain Diab, Gauthier et partout à Casablanca.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <a
                    href="#prestations"
                    className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-white bg-[#2F4A3B] rounded-lg hover:bg-[#23382C] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B] focus-visible:ring-offset-2"
                  >
                    Consulter les annonces
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      'Bonjour, je souhaite prendre rendez-vous pour un massage réservé aux femmes à Casablanca.'
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#1C1B18] bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B] focus-visible:ring-offset-2"
                  >
                    <WhatsAppOfficialIcon className="w-4 h-4 text-[#25D366]" />
                    <span>WhatsApp {WHATSAPP_DISPLAY}</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[300px] sm:min-h-[380px] rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
                  <EditorialImage
                    src={HERO_IMAGE}
                    alt="Cabine de massage sereine et lumineuse réservée aux femmes à Casablanca"
                    fallbackTitle="Suite Bien-Être Casablanca"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* 4-column Trust & Booking Strip below hero split */}
            <div className="mt-12 pt-8 border-t border-stone-200 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              <div>
                <p className="font-mono-tabular text-xl sm:text-2xl font-medium text-[#1C1B18]">
                  100 % Femmes
                </p>
                <p className="text-xs sm:text-sm text-[#5C5850] mt-1">
                  Clientèle exclusivement féminine et cadre discret
                </p>
              </div>
              <div>
                <p className="font-mono-tabular text-xl sm:text-2xl font-medium text-[#1C1B18]">
                  09h – 22h
                </p>
                <p className="text-xs sm:text-sm text-[#5C5850] mt-1">
                  Ouvert 7j/7 sur rendez-vous à Casablanca
                </p>
              </div>
              <div>
                <p className="font-mono-tabular text-xl sm:text-2xl font-medium text-[#1C1B18]">
                  Studio & Domicile
                </p>
                <p className="text-xs sm:text-sm text-[#5C5850] mt-1">
                  Table professionnelle et huiles bio fournies
                </p>
              </div>
              <div>
                <p className="font-mono-tabular text-xl sm:text-2xl font-medium text-[#1C1B18]">
                  +212 700 170 411
                </p>
                <p className="text-xs sm:text-sm text-[#5C5850] mt-1">
                  Réponse directe et rapide via WhatsApp
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* CATALOGUE DES ANNONCES */}
        <section id="prestations" className="py-16 lg:py-24 border-b border-stone-200">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
              <div>
                <p className="text-xs font-medium text-[#2F4A3B] mb-2">
                  Annonces publiées · Casablanca
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C1B18] text-balance">
                  Séances de massage disponibles
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="tablist"
                  aria-label="Filtrer par type de massage"
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F3F1EC] rounded-lg border border-stone-200"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('Toutes')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === 'Toutes'
                        ? 'bg-white text-[#1C1B18] shadow-xs'
                        : 'text-[#5C5850] hover:text-[#1C1B18]'
                    }`}
                  >
                    Toutes
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategory === cat
                          ? 'bg-white text-[#1C1B18] shadow-xs'
                          : 'text-[#5C5850] hover:text-[#1C1B18]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filtrer par lieu de séance"
                  value={selectedMode}
                  onChange={(e) =>
                    setSelectedMode(e.target.value as 'Tous' | 'Studio Privé' | 'À Domicile')
                  }
                  className="px-3 py-2 text-xs font-medium bg-white border border-stone-200 rounded-lg text-[#1C1B18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                >
                  <option value="Tous">Tous les lieux</option>
                  <option value="Studio Privé">En studio privé</option>
                  <option value="À Domicile">À domicile</option>
                </select>
              </div>
            </div>

            {loadError && (
              <p className="text-xs text-[#5C5850] mb-6">{loadError}</p>
            )}

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="bg-white border border-stone-200 rounded-xl overflow-hidden animate-pulse"
                  >
                    <div className="aspect-[4/3] bg-stone-200" />
                    <div className="p-6 space-y-3">
                      <div className="h-3 w-40 bg-stone-200 rounded" />
                      <div className="h-6 w-3/4 bg-stone-200 rounded" />
                      <div className="h-14 w-full bg-stone-100 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredAnnonces.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center">
                <p className="font-display text-2xl font-medium text-[#1C1B18] mb-2">
                  Aucune annonce dans cette catégorie pour le moment
                </p>
                <p className="text-sm text-[#5C5850] mb-5">
                  Réinitialisez les filtres ou contactez-moi sur WhatsApp pour une séance personnalisée.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('Toutes');
                    setSelectedMode('Tous');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2F4A3B] rounded-lg hover:bg-[#23382C] transition-colors"
                >
                  Afficher toutes les annonces
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {filteredAnnonces.map((annonce) => {
                  const asset = IMAGE_ASSETS[annonce.imageKey] || IMAGE_ASSETS.argan;
                  const waHref = buildWhatsAppUrl(
                    `Bonjour, je souhaite réserver l'annonce « ${annonce.title} » (${annonce.durationMinutes} min · ${annonce.priceMad} MAD) à Casablanca.`
                  );

                  return (
                    <article
                      key={annonce.id}
                      className="bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between transition-colors hover:border-stone-300"
                    >
                      <div>
                        <div className="aspect-[4/3] w-full overflow-hidden bg-stone-100 border-b border-stone-100">
                          <EditorialImage
                            src={asset.src}
                            alt={`${annonce.title} — ${asset.alt}`}
                            fallbackTitle={annonce.title}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="p-6 sm:p-7">
                          {/* Clean unboxed metadata (zero-pill rule) */}
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5850] mb-2.5">
                            <span className="font-medium text-[#2F4A3B]">{annonce.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{annonce.durationMinutes} min</span>
                            <span aria-hidden="true">·</span>
                            <span>{annonce.serviceMode}</span>
                          </div>

                          <h3 className="font-display text-2xl font-semibold text-[#1C1B18] leading-snug mb-3">
                            {annonce.title}
                          </h3>

                          <p className="text-sm text-[#5C5850] leading-relaxed mb-5 line-clamp-3">
                            {annonce.description}
                          </p>

                          {annonce.benefits.length > 0 && (
                            <ul className="space-y-1.5 mb-5 text-xs text-[#5C5850]">
                              {annonce.benefits.slice(0, 3).map((benefit, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <Check className="w-3.5 h-3.5 text-[#2F4A3B] mt-0.5 shrink-0" aria-hidden="true" />
                                  <span>{benefit}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>

                      <div className="px-6 sm:px-7 pb-6 pt-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="font-mono-tabular text-lg font-medium text-[#1C1B18]">
                            {annonce.priceMad} MAD
                          </div>
                          <div className="text-xs text-[#5C5850] flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 text-[#2F4A3B] shrink-0" aria-hidden="true" />
                            <span className="truncate max-w-[220px]">{annonce.neighborhood}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveAnnonce(annonce)}
                            className="px-3.5 py-2 text-xs font-medium text-[#1C1B18] bg-[#F3F1EC] hover:bg-stone-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            Détails
                          </button>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#25D366] hover:bg-[#1EBE5D] rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <WhatsAppOfficialIcon className="w-4 h-4 shrink-0" />
                            <span>Réserver</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* PRATICIEN & ENGAGEMENTS */}
        <section id="apropos" className="py-16 lg:py-24 bg-[#F3F1EC] border-b border-stone-200">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              <div className="lg:col-span-5">
                <div className="aspect-[3/4] rounded-xl overflow-hidden border border-stone-200 bg-stone-200 max-w-md mx-auto lg:mx-0">
                  <EditorialImage
                    src={PRACTITIONER_IMAGE}
                    alt="Praticien marocain diplômé en massage bien-être pour femmes à Casablanca"
                    fallbackTitle="Praticien Diplômé Casablanca"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-[#2F4A3B] mb-2">
                  Votre praticien à Casablanca
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1B18] text-balance mb-5">
                  Un savoir-faire professionnel guidé par le respect et la confiance
                </h2>
                <p className="text-base text-[#5C5850] leading-relaxed mb-8">
                  Jeune praticien marocain certifié en massothérapie et récupération musculaire, je
                  consacre exclusivement mon activité au bien-être des femmes à Casablanca. Chaque
                  rendez-vous est préparé avec rigueur afin d’offrir une parenthèse apaisante,
                  sans gêne et en toute sérénité.
                </p>

                <div className="space-y-6 border-t border-stone-300 pt-6">
                  <div>
                    <h3 className="text-base font-semibold text-[#1C1B18] mb-1">
                      01. Exclusivité féminine et pudeur absolue
                    </h3>
                    <p className="text-sm text-[#5C5850] leading-relaxed">
                      Technique de drapage professionnel permanente : seule la zone massée est
                      découverte, dans le respect total de votre confort et de vos limites.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#1C1B18] mb-1">
                      02. Huiles marocaines naturelles & hygiène stricte
                    </h3>
                    <p className="text-sm text-[#5C5850] leading-relaxed">
                      Utilisation exclusive d’huile d’argan bio, d’amande douce et d’essences
                      florales du Maroc, avec draps et serviettes stérilisés pour chaque cliente.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#1C1B18] mb-1">
                      03. Échange direct sans intermédiaire sur WhatsApp
                    </h3>
                    <p className="text-sm text-[#5C5850] leading-relaxed">
                      Vous me contactez directement au {WHATSAPP_DISPLAY} pour choisir votre soin,
                      préciser vos attentes de pression et fixer votre créneau.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* QUARTIERS CASABLANCA & FAQ SEO */}
        <section id="quartiers" className="py-16 lg:py-24 border-b border-stone-200">
          <div className="max-w-6xl mx-auto px-5 sm:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-medium text-[#2F4A3B] mb-2">
                Présence locale · Grand Casablanca
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1B18] text-balance mb-3">
                Quartiers desservis à Casablanca
              </h2>
              <p className="text-sm sm:text-base text-[#5C5850]">
                Accueil sur rendez-vous en cabinet privé calme ou déplacement complet avec table de
                massage à votre domicile dans les principaux quartiers de Casablanca.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
              {CASABLANCA_ZONES.map((zone) => (
                <div
                  key={zone.name}
                  className="bg-white border border-stone-200 rounded-xl p-6"
                >
                  <h3 className="text-base font-semibold text-[#1C1B18] mb-1.5 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#2F4A3B] shrink-0" aria-hidden="true" />
                    <span>{zone.name}</span>
                  </h3>
                  <p className="text-sm text-[#5C5850] leading-relaxed">{zone.detail}</p>
                </div>
              ))}
            </div>

            <div id="questions" className="pt-12 border-t border-stone-200">
              <div className="max-w-2xl mb-8">
                <p className="text-xs font-medium text-[#2F4A3B] mb-2">Informations pratiques</p>
                <h2 className="font-display text-3xl font-semibold text-[#1C1B18]">
                  Questions fréquentes
                </h2>
              </div>

              <div className="divide-y divide-stone-200 border-y border-stone-200 bg-white rounded-xl px-6">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div key={item.q} className="py-5">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-4 text-left font-medium text-[#1C1B18] hover:text-[#2F4A3B] transition-colors"
                      >
                        <span className="text-sm sm:text-base">{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-3 text-sm text-[#5C5850] leading-relaxed pr-6">
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* FORMULAIRE DE RÉSERVATION WHATSAPP */}
        <section id="reservation" className="py-16 lg:py-24 bg-[#F3F1EC]">
          <div className="max-w-4xl mx-auto px-5 sm:px-8">
            <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10">
              <div className="max-w-xl mb-8">
                <p className="text-xs font-medium text-[#2F4A3B] mb-2">
                  Prise de rendez-vous directe
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1B18] mb-2">
                  Préparer votre demande sur WhatsApp
                </h2>
                <p className="text-sm text-[#5C5850]">
                  Sélectionnez votre prestation et votre quartier à Casablanca : votre message est
                  prêt à être envoyé directement au {WHATSAPP_DISPLAY}.
                </p>
              </div>

              <form onSubmit={handleBookingSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="client-name" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Votre prénom
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => {
                      setClientName(e.target.value);
                      setBookingUrl(null);
                    }}
                    placeholder="Ex : Salma"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                  />
                </div>

                <div>
                  <label htmlFor="client-neighborhood" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Quartier à Casablanca
                  </label>
                  <select
                    id="client-neighborhood"
                    value={clientNeighborhood}
                    onChange={(e) => {
                      setClientNeighborhood(e.target.value);
                      setBookingUrl(null);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                  >
                    {CASABLANCA_NEIGHBORHOODS.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="client-service" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Prestation souhaitée
                  </label>
                  <select
                    id="client-service"
                    value={clientService}
                    onChange={(e) => {
                      setClientService(e.target.value);
                      setBookingUrl(null);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                  >
                    {annonces.map((a) => (
                      <option key={a.id} value={`${a.title} (${a.priceMad} MAD)`}>
                        {a.title} — {a.priceMad} MAD
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="client-slot" className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Créneau souhaité
                  </label>
                  <select
                    id="client-slot"
                    value={clientSlot}
                    onChange={(e) => {
                      setClientSlot(e.target.value);
                      setBookingUrl(null);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-stone-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F4A3B]"
                  >
                    <option value="Matinée (09h30 – 12h30)">Matinée (09h30 – 12h30)</option>
                    <option value="Début d’après-midi (13h – 16h30)">Début d’après-midi (13h – 16h30)</option>
                    <option value="Fin d’après-midi (17h – 20h)">Fin d’après-midi (17h – 20h)</option>
                    <option value="Soirée (20h – 22h)">Soirée (20h – 22h)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <span className="block text-xs font-medium text-[#1C1B18] mb-1.5">
                    Lieu de la séance
                  </span>
                  <div className="inline-flex gap-2 p-1 bg-[#F3F1EC] rounded-lg border border-stone-200">
                    {(['À Domicile', 'Studio Privé'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setClientLocationMode(mode);
                          setBookingUrl(null);
                        }}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${
                          clientLocationMode === mode
                            ? 'bg-white text-[#1C1B18] shadow-xs'
                            : 'text-[#5C5850] hover:text-[#1C1B18]'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {formError && (
                  <div className="sm:col-span-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    {formError}
                  </div>
                )}

                <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="submit"
                    className="px-6 py-3 text-sm font-semibold text-white bg-[#2F4A3B] hover:bg-[#23382C] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Préparer mon message WhatsApp
                  </button>

                  {bookingUrl && (
                    <a
                      href={bookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#25D366] hover:bg-[#1EBE5D] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <WhatsAppOfficialIcon className="w-5 h-5 shrink-0" />
                      <span>Ouvrir WhatsApp et envoyer</span>
                    </a>
                  )}
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* QUIET FOOTER */}
      <footer className="bg-[#FAF9F6] border-t border-stone-200 py-10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-xl font-semibold text-[#1C1B18]">Maison Séréna Casablanca</p>
            <p className="text-xs text-[#5C5850] mt-1">
              Massage professionnel exclusivement pour femmes · Casablanca, Maroc · WhatsApp{' '}
              {WHATSAPP_DISPLAY}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#5C5850]">
            <a href="#prestations" className="hover:text-[#1C1B18]">
              Annonces
            </a>
            <a href="#quartiers" className="hover:text-[#1C1B18]">
              Quartiers
            </a>
            <a
              href={buildWhatsAppUrl('Bonjour, je souhaite un renseignement.')}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1C1B18]"
            >
              Contact WhatsApp
            </a>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 text-stone-400 hover:text-[#1C1B18] transition-colors"
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Espace Praticien</span>
            </button>
          </div>
        </div>
      </footer>

      {/* DETAILS MODAL */}
      {activeAnnonce && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-annonce-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-stone-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="aspect-[16/9] w-full bg-stone-100 relative">
              <EditorialImage
                src={(IMAGE_ASSETS[activeAnnonce.imageKey] || IMAGE_ASSETS.argan).src}
                alt={activeAnnonce.title}
                fallbackTitle={activeAnnonce.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setActiveAnnonce(null)}
                aria-label="Fermer les détails"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-[#1C1B18] flex items-center justify-center hover:bg-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5850] mb-2">
                <span className="font-medium text-[#2F4A3B]">{activeAnnonce.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  {activeAnnonce.durationMinutes} min
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeAnnonce.serviceMode}</span>
              </div>

              <h3 id="modal-annonce-title" className="font-display text-3xl font-semibold text-[#1C1B18] mb-3">
                {activeAnnonce.title}
              </h3>

              <p className="text-sm text-[#5C5850] leading-relaxed mb-5">
                {activeAnnonce.description}
              </p>

              {activeAnnonce.benefits.length > 0 && (
                <div className="mb-5">
                  <h4 className="text-xs font-semibold text-[#1C1B18] mb-2">Points forts du soin</h4>
                  <ul className="space-y-2 text-sm text-[#5C5850]">
                    {activeAnnonce.benefits.map((b, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#2F4A3B] mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-[#2F4A3B] bg-[#F3F1EC] rounded-lg px-3.5 py-2.5 mb-6">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{activeAnnonce.womenOnlyNotice}</span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-stone-200">
                <div>
                  <div className="font-mono-tabular text-xl font-semibold text-[#1C1B18]">
                    {activeAnnonce.priceMad} MAD
                  </div>
                  <div className="text-xs text-[#5C5850]">{activeAnnonce.neighborhood}</div>
                </div>

                <a
                  href={buildWhatsAppUrl(
                    `Bonjour, je souhaite réserver la séance « ${activeAnnonce.title} » (${activeAnnonce.durationMinutes} min · ${activeAnnonce.priceMad} MAD) à Casablanca.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#25D366] hover:bg-[#1EBE5D] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <WhatsAppOfficialIcon className="w-5 h-5 shrink-0" />
                  <span>Réserver via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      <WhatsAppFloatingButton />
    </div>
  );
}
