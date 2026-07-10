import Link from "next/link";
import { notFound } from "next/navigation";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import {
  getCustomFlagBySlug,
  listCustomFlagSlugs,
  parseDetails,
  parseFeatureList,
} from "@/lib/shop";
import Configurator from "./Configurator";
import QuoteWidget from "./QuoteWidget";
import AccessoryCard from "./AccessoryCard";
import DownloadTemplate from "./DownloadTemplate";
import { MODULE_4_ACCESSORIES } from "@/lib/pricing-modules";
import { getRectConfig } from "@/lib/rect-flags";
import type { CustomFlagAccessory } from "@/lib/shop";

const FEATURE_ICONS: Record<string, string> = {
  material:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af7a897b509004606623f_div.flex-shrink-0.svg",
  printing:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af7b9e4bc1b67fe0a0d34_div.flex-shrink-0.svg",
  frame:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af7db82b8bfca206a1b9d_div.flex-shrink-0.svg",
  feel:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af7d26010effb729e9914_div.flex-shrink-0.svg",
  size:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af7e3f5a8b61a81e666c0_div.flex-shrink-0.svg",
  packaging:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af7e96a880302d54bb131_div.flex-shrink-0.svg",
};

const DEFAULT_FEATURE_ICON = FEATURE_ICONS.material;

function featureIcon(label: string): string {
  const key = label.toLowerCase();
  for (const [token, url] of Object.entries(FEATURE_ICONS)) {
    if (key.includes(token)) return url;
  }
  return DEFAULT_FEATURE_ICON;
}

// Brand "Two Materials" feature grid. Currently shown on the Beach Flags
// page only (gated by slug below) to match the scoped copy edit in
// handoff.md §17. Images live in /public/images.
const MATERIALS = [
  {
    image: "/images/material-ciclo.png",
    title: "CiCLO® — The only planet-friendly polyester flag on earth",
    description: "Wave goodbye to microplastics.",
  },
  {
    image: "/images/material-hemptex.png",
    title: "Hemptex® — The world's first flag made of hemp textile",
    description:
      "Crafted with hemp, made for change. 100% nature, 0% plastic.",
  },
];

// Hemptex® vs CiCLO® comparison. Beach Flags page only — replaces the
// DB-driven Product Features list in the UI (the DB row is untouched).
const COMPARISON = [
  {
    label: "Material",
    hemptex: "55% hemp / 45% cotton — 100% natural fibres",
    ciclo: "Polyester enhanced with CiCLO® technology",
  },
  {
    label: "Plastic content",
    hemptex: "0% — no oil-based fibres at all",
    ciclo:
      "Polyester-based, but biodegrades — no microplastics left behind",
  },
  {
    label: "Hand-feel",
    hemptex: "Heavier, natural, matte texture, premium",
    ciclo: "Lightweight, smooth — same as standard polyester",
  },
  { label: "Weight", hemptex: "140 gsm", ciclo: "110 gsm" },
  {
    label: "Print technique",
    hemptex: "Water-based pigment inks (digital)",
    ciclo: "Sublimation print (digital)",
  },
  {
    label: "UV resistance",
    hemptex:
      "50–100x more UV resistant than standard polyester (Blue Wool Scale rating 7–8)",
    ciclo: "Standard polyester-level UV resistance",
  },
  {
    label: "Colour lifespan",
    hemptex: "Up to 80–100+ years indoor colourfastness",
    ciclo: "Comparable to standard polyester",
  },
  {
    label: "End of life",
    hemptex: "Fully biodegradable in nature",
    ciclo:
      "Biodegrades up to 97% in active microbial environments (~3 years)",
  },
  {
    label: "Social impact",
    hemptex:
      "Direct income for female farming communities in the Himalayas, India",
    ciclo:
      "Sourced from certified CiCLO® partner (Georg+Otto Friedrich, Germany)",
  },
  {
    label: "Origin",
    hemptex: "Hemp grown in Uttarakhand, India — printed in Eindhoven, NL",
    ciclo: "Germany",
  },
  {
    label: "Certifications",
    hemptex: "Lab-tested pigment ink durability (ISO 105-B02)",
    ciclo: "OEKO-TEX® ECO PASSPORT, CSRD-proof, fire retardant",
  },
  {
    label: "Best for",
    hemptex: "Premium storytelling, maximum sustainability statement",
    ciclo: "High-volume, cost-conscious sustainable swap",
  },
  {
    label: "Price positioning",
    hemptex: "Premium",
    ciclo: "Accessible",
  },
];

export const revalidate = 300;

const ICONS = {
  microplastic:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698984a49e98ad2b3be83494_Component%201.svg",
  biodegradable:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/69897fcb580fbb67421bc8d9_Component%201.svg",
  uvResistant:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/6989817e34556ce4eaa07584_Component%201.svg",
  recyclable:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/6989819398d181cdb673313b_Component%201.svg",
  premium:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698981aee7ae20a2651d9249_Component%201.svg",
  sizeDefault:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/69898d0c270eaaabebe779e0_div.flex.svg",
  pricingTag:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/69899083de2fccca4e0967ce_span.flex.svg",
  customQty:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698ab5960cdf246545fb75cb_div.w-10.svg",
  enterprise:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698ab570c820260d1abe0be3_div.w-10.svg",
  configDefault:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698aae2243e66e96f084b303_Component%201.svg",
  shipping:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af72ca7625eb340ed44f4_Component%201.svg",
  returns:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698af733babbd6cdc6a81f71_Component%201.svg",
  designTemplate:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698ab2f4d3b6b3e85ef5064e_div.w-12.svg",
  designHire:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/698ab2fdacb4842fc33bf0ae_div.w-12.svg",
  faqPlus:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/69076ac506c5bc0db3dc02c3_ic_baseline-plus.svg",
  faqMinus:
    "https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/69076aaa65c1a1b4f9bb25df_ic_baseline-minus.svg",
};

// Base Configuration (Beach Flags) — the hardware foundation, single-select.
// Prices are the NL hardware-add-on surcharges from the PDF
// (pricing-modules.ts#HARDWARE_ADDONS). `price` is the surcharge in euros that
// the QuoteWidget folds into the flag subtotal (currently a one-time add, like
// the existing config step). The `name` must match the Intervlag finishing map
// (intervlag-skus.ts#CONFIG_FINISHING) so the production SKU gets the right
// FRAME / FRAME+BAG tokens.
const BASE_CONFIG_OPTIONS: {
  id: string;
  name: string;
  price: number;
  description: string;
}[] = [
  { id: "flag-only", name: "Flag Only", price: 0, description: "Just the flag — no hardware." },
  {
    id: "frame",
    name: "Include Frame",
    price: 24.95,
    description: "Flag plus the support frame.",
  },
  {
    id: "frame-bag",
    name: "Complete Set (Frame + Bag)",
    price: 38.95,
    description: "Flag, frame and a carry bag.",
  },
];

const FAQS = [
  {
    q: "How do I care for my Better Flag?",
    a: "Caring for your Better Flag is simple: rinse off dust or dirt with cold water, avoid machine drying, and bring the flag in during storms to extend its lifespan. And when the time comes to retire it, you won't be contributing to long-term pollution. Our biodegradable polyester enhanced with CiCLO® is engineered to break down in landfill conditions in approximately 3 years.",
  },
  {
    q: "How is a Better Flag printed?",
    a: "Each Better Flag is printed using high-quality dye-sublimation inks. The design is infused into the fabric in a post-print heat process, which ensures vibrant colours, excellent image clarity, and durability for outdoor use.",
  },
  {
    q: "How durable is a Better Flag?",
    a: "Better Flags deliver the same high-performance you'd expect from a conventional polyester flag. Typical lifespan under outdoor conditions can range from 2-5 years before significant wear appears.",
  },
  {
    q: "Do you make flags from natural materials?",
    a: 'Our sister brand, <a href="https://www.hemptex.earth/">Hemptex</a>, creates regenerative hemp-based flags that leave nothing behind but better soil. The hemp is ethically sourced from smallholder farmers in Uttarakhand, India, supporting rural communities, restoring land, and offering a completely natural, microplastic-free alternative.',
  },
];

export async function generateStaticParams() {
  const slugs = await listCustomFlagSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const flag = await getCustomFlagBySlug(slug);
  if (!flag) return {};
  return {
    title: `${flag.name} | Better Flags`,
    description: flag.excerpt ?? undefined,
  };
}

export default async function CustomFlagDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const flag = await getCustomFlagBySlug(slug);
  if (!flag) notFound();

  // Rectangular flags (Mast Flags, Vertical Banners) share a code-driven
  // size + production-route configurator. Null for every other flag, which
  // keeps Beach Flags etc. on their original DB-driven path. See rect-flags.ts.
  const rect = getRectConfig(flag.slug);
  const features = parseFeatureList(flag.productFeaturesHtml);
  const details = parseDetails(flag.detailsHtml);
  const featureHeading = details.heading ?? "Capture Attention, Naturally.";
  const featureBody = details.body ?? flag.excerpt ?? null;
  // The main configurator image should be a real product photo. Fall back
  // to the secondary gallery, then to the banner SVG only as a last resort.
  const heroImage =
    flag.mainImageUrls[0] ?? flag.moreImageUrls[0] ?? flag.bannerUrl ?? null;
  // The breadcrumb badge keeps the small SVG icon (this is the colorful
  // square next to "HOME > CUSTOM FLAGS > {flag}").
  const breadcrumbIcon = flag.bannerUrl ?? null;
  const galleryImages = [...flag.mainImageUrls, ...flag.moreImageUrls].filter(
    (u, i, a) => a.indexOf(u) === i,
  );
  const cheapestPrice = flag.pricings
    .map((p) => p.price)
    .find((p): p is string => Boolean(p));

  return (
    <div className="page-wrapper">
      {/* Preload the initial configurator hero image (LCP). The image itself
          renders as a CSS background on `.image-container` because the
          Configurator swaps that background when the shopper clicks a gallery
          thumbnail — so it can't be a `next/image`, but a high-priority
          preload still lets the browser fetch it during first paint. */}
      {heroImage && (
        <link rel="preload" as="image" href={heroImage} fetchPriority="high" />
      )}
      <div className="global-styles w-embed" />
      <Navigation />
      <main className="main-wrapper">
        <Configurator slug={flag.slug}>
          <section id="discover" className="section_quote is-less">
            <div className="container-large">
              <div className="padding-global has-more-padding">
                <div className="steps_container has-more-padding">
                  <div className="go-back-section">
                    {breadcrumbIcon && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={breadcrumbIcon}
                        loading="lazy"
              decoding="async"
                        alt={flag.name}
                        className="banner-image"
                      />
                    )}
                    <div className="div-block-15">
                      <Link href="/" className="link-block w-inline-block">
                        <div className="text-block-30">HOME</div>
                      </Link>
                      <div className="text-block-32">&gt;</div>
                      <Link
                        href="/custom-flags"
                        className="link-block-2 w-inline-block"
                      >
                        <div className="text-block-31">CUSTOM FLAGS</div>
                      </Link>
                      <div className="text-block-33">&gt;</div>
                      <div id="FlagType" className="flagtype">
                        {flag.name}
                      </div>
                    </div>
                  </div>

                  <div className="product-main-container">
                      <div className="image-wrapper">
                        <div className="image-container-wrapper">
                          <div
                            className="image-container"
                            style={
                              heroImage
                                ? {
                                    backgroundImage: `url(${heroImage})`,
                                    backgroundSize: "cover",
                                    backgroundPosition: "center",
                                    backgroundRepeat: "no-repeat",
                                  }
                                : undefined
                            }
                          />
                        </div>
                        {galleryImages.length > 0 && (
                          <div className="_2nd-more-images">
                            <div className="collection-list-wrapper">
                              <div role="list" className="collection-list-2">
                                {galleryImages.map((url) => (
                                  <div
                                    key={url}
                                    role="listitem"
                                    className="collection-item"
                                  >
                                    <div className="more-image">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={url}
                                        loading="lazy"
              decoding="async"
                                        alt=""
                                        className="image-3"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="product-container">
                        <div className="microplastic-tag">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={ICONS.microplastic}
                            loading="lazy"
              decoding="async"
                            alt=""
                          />
                          <div className="text-block-3">Microplastic-Free</div>
                        </div>

                        <div className="product-info">
                          <h3 className="heading-22">
                            World&apos;s First <br />
                          </h3>
                          <div className="div-block-14">
                            <h3 className="heading-22 is_more-padding">
                              <strong className="microplastic">
                                Biodegradable Polyester{" "}
                              </strong>
                            </h3>
                          </div>
                          <h3 className="flagtypetitle">{flag.name}</h3>
                          {flag.excerpt && (
                            <div className="text-block-2">
                              {flag.excerpt}
                              <strong className="bold-text-2">
                                {" "}
                                <br />
                                Leave no trace.
                              </strong>
                            </div>
                          )}
                          {cheapestPrice && (
                            <div className="text-block-4">
                              Starting at{" "}
                              <strong className="bold-text">
                                {cheapestPrice}
                              </strong>{" "}
                              ex. VAT
                            </div>
                          )}
                        </div>

                        <div className="tag-container">
                          {[
                            { name: "Biodegradable", icon: ICONS.biodegradable },
                            { name: "UV-Resistant", icon: ICONS.uvResistant },
                            { name: "100% Recyclable", icon: ICONS.recyclable },
                            { name: "Premium Quality", icon: ICONS.premium },
                          ].map((tag) => (
                            <div key={tag.name} className="tag-box">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={tag.icon} loading="lazy"
              decoding="async" alt="" />
                              <div className="tag-name">
                                <strong>{tag.name}</strong>
                              </div>
                            </div>
                          ))}
                        </div>

                        {flag.models.length > 0 && (
                          <div
                            id="Specs"
                            className="model-container"
                            data-step="model"
                            data-step-title="Choose Your Model"
                          >
                            <div className="model-title">
                              <div className="text-block-5">
                                Choose Your Model
                              </div>
                            </div>
                            <div className="model-types">
                              <div role="list" className="collection-list-5">
                                {flag.models.map((m) => (
                                  <div
                                    key={m.id}
                                    role="listitem"
                                    className="model-option"
                                    data-fc-option=""
                                    data-fc-type="model"
                                    data-fc-id={m.id}
                                    data-fc-name={m.title ?? m.name}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={m.imageUrl ?? ICONS.sizeDefault}
                                      loading="lazy"
              decoding="async"
                                      alt={m.title ?? m.name}
                                      className="sizeimage"
                                    />
                                    <div className="sizetitle">
                                      {m.title ?? m.name}
                                    </div>
                                    {m.description && (
                                      <div className="actual-size">
                                        {m.description}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        <div
                          id="MaterialSelect"
                          className="model-container"
                          data-step="material"
                          data-step-title="Select Material"
                        >
                          <div className="model-title">
                            <div className="text-block-5">Select Material</div>
                          </div>
                          <div className="model-types">
                            <div role="list" className="collection-list-5">
                              <div
                                role="listitem"
                                className="model-option material-option"
                                data-fc-option=""
                                data-fc-type="material"
                                data-fc-id="hemptex"
                                data-fc-name="Hemptex®"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src="/images/material-hemptex.png"
                                  alt=""
                                  loading="lazy"
              decoding="async"
                                  className="material-image"
                                />
                                <div className="material-body">
                                  <span className="material-name">
                                    Hemptex®
                                  </span>
                                  <div className="actual-size">
                                    140gsm. One of a kind fully natural fabric
                                    for flags. World&apos;s only flags made of
                                    Hemp. High UV vastness. Most sustainable
                                    option in the world. Every flag supports
                                    farming communities in India.
                                  </div>
                                  <a
                                    href="https://www.hemptex.earth/sustainability"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="material-learn-more"
                                  >
                                    Learn More
                                  </a>
                                </div>
                              </div>
                              <div
                                role="listitem"
                                className="model-option material-option"
                                data-fc-option=""
                                data-fc-type="material"
                                data-fc-id="ciclo"
                                data-fc-name="CiCLO®"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src="/images/material-ciclo.png"
                                  alt=""
                                  loading="lazy"
              decoding="async"
                                  className="material-image"
                                />
                                <div className="material-body">
                                  <span className="material-name">CiCLO®</span>
                                  <div className="actual-size">
                                    Biodegradable polyester fabric (110 g/m²)
                                    with up to 98% print show-through.
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {rect ? (
                          <div
                            id="deliverySection"
                            className="bf-ds"
                            data-step="delivery"
                            data-step-title="Production & Delivery"
                          >
                            <h3 className="bf-dt">Production &amp; Delivery</h3>
                            <div className="bf-do">
                              {rect.routeOrder.map((route) => {
                                const meta = rect.routeMeta[route];
                                return (
                                  <div
                                    key={route}
                                    data-delivery={meta.material}
                                    className="bf-dopt"
                                    data-fc-option=""
                                    data-fc-type="delivery"
                                    data-fc-id={route}
                                    data-fc-name={meta.label}
                                  >
                                    <div className="bf-dn">
                                      <span>{meta.label}</span>
                                    </div>
                                    <div className="bf-dd">
                                      {meta.leadLabel}
                                      {meta.moq > 1
                                        ? ` · MOQ ${meta.moq} pieces`
                                        : ""}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div
                            id="deliverySection"
                            className="bf-ds"
                            data-step="delivery"
                            data-step-title="Delivery Routing"
                          >
                            <h3 className="bf-dt">Delivery Routing</h3>
                            <div className="bf-do">
                              <div
                                data-delivery="express"
                                className="bf-dopt"
                                data-fc-option=""
                                data-fc-type="delivery"
                                data-fc-id="express"
                                data-fc-name="5 Days – NL Production (Interflag)"
                              >
                                <div className="bf-dn">
                                  <span>5 Days · NL Production (Interflag)</span>
                                  <span className="bf-bg bf-bge">€€</span>
                                </div>
                                <div className="bf-dd">
                                  CiCLO® sublimation — Interflag NL · 5 working
                                  days
                                </div>
                              </div>
                              <div
                                data-delivery="standard"
                                className="bf-dopt bf-dsel bf-cost-effective"
                                data-fc-option=""
                                data-fc-type="delivery"
                                data-fc-id="standard"
                                data-fc-name="3 Weeks – Chinese Production"
                              >
                                <div className="bf-dn">
                                  <span>3 Weeks · Chinese Production</span>
                                  <span className="bf-bg bf-bgd">
                                    € · Most cost-effective
                                  </span>
                                </div>
                                <div className="bf-dd">
                                  CiCLO® sublimation — Made in China · 3 weeks
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {rect ? (
                          <div
                            className="sepc-container"
                            data-step="size"
                            data-step-title="Select Size"
                          >
                            <div className="spec-title">
                              <div className="text-block-5">Select Size</div>
                            </div>
                            <div className="spec-types">
                              <div role="list" className="collection-list-5">
                                {rect.sizes.map((s) => (
                                  <div
                                    key={s}
                                    role="listitem"
                                    className="spec-option"
                                    data-fc-option=""
                                    data-fc-type="size"
                                    data-fc-id={s}
                                    data-fc-name={`${s} cm`}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={ICONS.sizeDefault}
                                      loading="lazy"
              decoding="async"
                                      alt={`${s} cm`}
                                      className="sizeimage"
                                    />
                                    <div className="sizetitle">
                                      {s.replace("x", " × ")} cm
                                    </div>
                                    <div className="actual-size">{s} cm</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : (
                          flag.sizes.length > 0 && (
                            <div
                              className="sepc-container"
                              data-step="size"
                              data-step-title="Select Size"
                            >
                              <div className="spec-title">
                                <div className="text-block-5">Select Size</div>
                              </div>
                              <div className="spec-types">
                                <div role="list" className="collection-list-5">
                                  {flag.sizes.map((s) => (
                                    <div
                                      key={s.id}
                                      role="listitem"
                                      className="spec-option"
                                      data-fc-option=""
                                      data-fc-type="size"
                                      data-fc-id={s.id}
                                      data-fc-name={s.name}
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={s.imageUrl ?? ICONS.sizeDefault}
                                        loading="lazy"
              decoding="async"
                                        alt={s.name}
                                        className="sizeimage"
                                      />
                                      <div className="sizetitle">{s.name}</div>
                                      {s.miniLabel && (
                                        <div className="actual-size">
                                          {s.miniLabel}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )
                        )}

                        {(rect || flag.pricings.length > 0) && (
                          <div
                            className="quantity-container"
                            data-step="quantity"
                            data-step-title="Quantity & Pricing"
                          >
                            <div className="spec-quantity-title">
                              <div className="text-block-5">
                                Quantity &amp; Pricing
                              </div>
                            </div>
                            <div className="spec-quantity-pricing-types">
                              <div role="list" className="collection-list-8">
                                {rect
                                  ? rect.qtyTiers.map((qty) => (
                                      <div
                                        key={qty}
                                        role="listitem"
                                        className="spec-quantity-pricing-option"
                                        data-fc-option=""
                                        data-fc-type="pricing"
                                        data-fc-id={`rect-q-${qty}`}
                                        data-fc-name={`${qty}x`}
                                        data-fc-quantity={String(qty)}
                                        data-fc-price=""
                                      >
                                        <div className="quanitity-box">
                                          <div className="quantitycount">
                                            {`${qty}x`}
                                          </div>
                                        </div>
                                        <div className="price-box">
                                          <div className="quantityprice">—</div>
                                          <div className="text-block-49">
                                            /each
                                            <br />
                                          </div>
                                        </div>
                                      </div>
                                    ))
                                  : flag.pricings.map((p) => (
                                      <div
                                        key={p.id}
                                        role="listitem"
                                        className="spec-quantity-pricing-option"
                                        data-fc-option=""
                                        data-fc-type="pricing"
                                        data-fc-id={p.id}
                                        data-fc-name={p.quantity ?? p.name}
                                        data-fc-quantity={p.quantity ?? ""}
                                        data-fc-price={p.price ?? ""}
                                      >
                                        <div className="quanitity-box">
                                          <div className="quantitycount">
                                            {p.quantity ?? p.name}
                                          </div>
                                          {p.tagImageUrl && (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                              src={p.tagImageUrl}
                                              loading="lazy"
              decoding="async"
                                              alt=""
                                              className="image-6"
                                            />
                                          )}
                                        </div>
                                        <div className="price-box">
                                          {p.price && (
                                            <div className="quantityprice">
                                              {p.price}
                                            </div>
                                          )}
                                          <div className="text-block-49">
                                            /each
                                            <br />
                                          </div>
                                          {p.discount && (
                                            <div className="discount">
                                              {p.discount}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                              </div>
                            </div>

                            <div
                              id="custom-quantity"
                              className="spec-quantity-pricing-option"
                            >
                              <div className="div-block-7">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={ICONS.customQty}
                                  loading="lazy"
              decoding="async"
                                  alt=""
                                />
                                <div className="text-block-18">
                                  Custom Quantity
                                </div>
                              </div>
                              <div className="custom-box">
                                <div className="custom-quantity-input w-form">
                                  <div className="form">
                                    <input
                                      className="quantity-input w-input"
                                      maxLength={256}
                                      placeholder=""
                                      type="text"
                                    />
                                    <button
                                      type="button"
                                      className="quantity-submit w-button"
                                    >
                                      Submit
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="spec-is_enterprise">
                              <div className="div-block-6">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={ICONS.enterprise}
                                  loading="lazy"
              decoding="async"
                                  alt=""
                                />
                                <div>
                                  <div className="text-block-18">
                                    Enterprise (100+)
                                  </div>
                                  <div className="text-block-19">
                                    Custom pricing &amp; dedicated support
                                  </div>
                                </div>
                              </div>
                              <Link
                                href="/contact-us"
                                className="contact-us"
                              >
                                Contact Us →
                              </Link>
                            </div>
                          </div>
                        )}

                        {rect && rect.finishing.length > 0 ? (
                          <div
                            className="config-container"
                            data-step="configuration"
                            data-step-title="Finishing"
                          >
                            <div className="config-title">
                              <div className="text-block-5">Finishing</div>
                            </div>
                            <div className="config-types">
                              <div role="list" className="collection-list-6">
                                {rect.finishing.map((c) => (
                                  <div
                                    key={c.id}
                                    role="listitem"
                                    className="config-options"
                                    data-fc-option=""
                                    data-fc-type="configuration"
                                    data-fc-id={c.id}
                                    data-fc-name={c.name}
                                    data-fc-price="0"
                                    data-fc-min-size={c.minSize ?? ""}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={ICONS.configDefault}
                                      loading="lazy"
              decoding="async"
                                      alt={c.name}
                                      className="image"
                                    />
                                    <div className="configurationtitle">
                                      {c.name}
                                    </div>
                                    <div className="configurationimage">
                                      {c.note}
                                    </div>
                                    <div className="configurationprice">
                                      Included
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : flag.slug === "beach-flags" ? (
                          // Beach Flags: fixed hardware-foundation options
                          // (single-select radios). Overrides the DB
                          // configurations so the labels + surcharges match the
                          // PDF spec; see BASE_CONFIG_OPTIONS.
                          <div
                            className="config-container"
                            data-step="configuration"
                            data-step-title="Base Configuration"
                          >
                            <div className="config-title">
                              <div className="text-block-5">
                                Base Configuration
                              </div>
                            </div>
                            <div className="config-types">
                              <div role="list" className="collection-list-6">
                                {BASE_CONFIG_OPTIONS.map((c) => (
                                  <div
                                    key={c.id}
                                    role="listitem"
                                    className="config-options"
                                    data-fc-option=""
                                    data-fc-type="configuration"
                                    data-fc-id={c.id}
                                    data-fc-name={c.name}
                                    data-fc-price={String(c.price)}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={ICONS.configDefault}
                                      loading="lazy"
              decoding="async"
                                      alt={c.name}
                                      className="image"
                                    />
                                    <div className="configurationtitle">
                                      {c.name}
                                    </div>
                                    <div className="configurationimage">
                                      {c.description}
                                    </div>
                                    <div className="configurationprice">
                                      {c.price > 0
                                        ? `+€${c.price.toFixed(2)}`
                                        : "Included"}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : (
                          flag.configurations.length > 0 && (
                            <div
                              className="config-container"
                              data-step="configuration"
                              data-step-title="Configuration"
                            >
                              <div className="config-title">
                                <div className="text-block-5">Configuration</div>
                              </div>
                              <div className="config-types">
                                <div role="list" className="collection-list-6">
                                  {flag.configurations.map((c) => (
                                    <div
                                      key={c.id}
                                      role="listitem"
                                      className="config-options"
                                      data-fc-option=""
                                      data-fc-type="configuration"
                                      data-fc-id={c.id}
                                      data-fc-name={c.title ?? c.name}
                                      data-fc-price={c.price ?? ""}
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={c.imageUrl ?? ICONS.configDefault}
                                        loading="lazy"
              decoding="async"
                                        alt={c.title ?? c.name}
                                        className="image"
                                      />
                                      <div className="configurationtitle">
                                        {c.title ?? c.name}
                                      </div>
                                      {c.description && (
                                        <div className="configurationimage">
                                          {c.description}
                                        </div>
                                      )}
                                      <div className="configurationprice">
                                        {c.price ?? "—"}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )
                        )}

                        {rect ? (
                          // Rectangular flags (Mast, Vertical Banner) render
                          // their DB-linked accessories only — the rows joined
                          // via custom_flag_accessory_options. No hard-coded
                          // list and no beach-flag MODULE_4 PDF merge/fallback.
                          // The step is ALWAYS rendered so it appears as an
                          // accordion step even when no accessories are linked
                          // yet; empty → a placeholder label (see below).
                          <div
                            className="accessories-container"
                            data-step="accessories"
                            data-step-title="Add Accessories"
                          >
                            <div className="accessories-title">
                              <div className="text-block-5">Add Accessories</div>
                            </div>
                            {flag.accessories.length > 0 ? (
                              <div
                                role="list"
                                className="collection-list w-dyn-items"
                              >
                                {flag.accessories.map((a) => (
                                  <div
                                    key={a.id}
                                    role="listitem"
                                    className="w-dyn-item"
                                  >
                                    <AccessoryCard accessory={a} />
                                  </div>
                                ))}
                              </div>
                            ) : (
                              // TEMPORARY placeholder shown until accessories are
                              // linked to this flag via custom_flag_accessory_options.
                              <div className="text-block-5" style={{ opacity: 0.6 }}>
                                Accessories for this flag are coming soon.
                              </div>
                            )}
                          </div>
                        ) : (() => {
                          // Source of truth for prices = PDF Module 4. We
                          // keep the DB accessories (which carry images +
                          // descriptions) but override each price from the
                          // PDF when the names match. Then we drop bare PDF
                          // cards that duplicate a DB card with an image.
                          //
                          // Normalization is intentionally aggressive: strips
                          // ALL non-alphanumerics so "Black-Cross-Base",
                          // "Black Cross Base", and "Black  Cross  Base" all
                          // collapse to the same key. Spelling variants are
                          // canonicalized too ("gray" → "grey") so the DB's
                          // "Water bag gray" matches the PDF's "Water Bag
                          // Grey" instead of rendering as two cards.
                          const norm = (s: string) =>
                            s
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, " ")
                              .replace(/\bgray\b/g, "grey")
                              .trim();
                          // Substring match catches DB entries that carry
                          // brand prefixes or suffixes (e.g. "BF Black Cross
                          // Base" → "Black Cross Base"). We pick the longest
                          // PDF key contained in the DB name to avoid
                          // matching "Bag" inside "Water Bag Grey".
                          const pdfKeys = MODULE_4_ACCESSORIES.map((a) => ({
                            key: norm(a.name),
                            price: a.price,
                            sku: a.sku,
                          })).sort((a, b) => b.key.length - a.key.length);
                          const matchPdf = (
                            dbName: string,
                          ): { price: number; sku: string } | undefined => {
                            const k = norm(dbName);
                            const exact = pdfKeys.find((p) => p.key === k);
                            if (exact) return exact;
                            return pdfKeys.find((p) => k.includes(p.key));
                          };
                          const dbAccessories: CustomFlagAccessory[] =
                            flag.accessories.map((a) => {
                              const pdf = matchPdf(a.name);
                              if (pdf === undefined) return a;
                              // Stamp the PDF Module 4 price AND SKU onto the
                              // matched DB card so the SKU chip renders even
                              // while accessories.sku_code is unpopulated in
                              // Webflow/Supabase. A real DB sku_code, once
                              // populated, still wins over the derived one.
                              return {
                                ...a,
                                price: `€${pdf.price.toFixed(2)}`,
                                discount: null,
                                discountedPrice: null,
                                skuCode: a.skuCode ?? pdf.sku,
                                details: a.details ?? pdf.sku,
                              };
                            });
                          // A PDF SKU is "covered" if any DB entry matches
                          // it (either exactly or as a substring). Only the
                          // truly uncovered ones get rendered as bare cards.
                          const dbNorms = flag.accessories.map((a) =>
                            norm(a.name),
                          );
                          const isCovered = (pdfName: string): boolean => {
                            const p = norm(pdfName);
                            return dbNorms.some(
                              (d) => d === p || d.includes(p) || p.includes(d),
                            );
                          };
                          const pdfMissing: CustomFlagAccessory[] =
                            MODULE_4_ACCESSORIES.filter(
                              (a) => !isCovered(a.name),
                            ).map((a) => ({
                              id: `pdf-${a.sku.toLowerCase()}`,
                              name: a.name,
                              slug: a.sku.toLowerCase(),
                              imageUrl: null,
                              price: `€${a.price.toFixed(2)}`,
                              discount: null,
                              discountedPrice: null,
                              details: a.sku,
                              skuCode: a.sku,
                              weightGrams: null,
                            }));
                          const all = [...dbAccessories, ...pdfMissing];
                          if (all.length === 0) return null;
                          return (
                            <div
                              className="accessories-container"
                              data-step="accessories"
                              data-step-title="Add Accessories"
                            >
                              <div className="accessories-title">
                                <div className="text-block-5">
                                  Add Accessories
                                </div>
                              </div>
                              <div
                                role="list"
                                className="collection-list w-dyn-items"
                              >
                                {all.map((a) => (
                                  <div
                                    key={a.id}
                                    role="listitem"
                                    className="w-dyn-item"
                                  >
                                    <AccessoryCard accessory={a} />
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}

                        <div className="design-container">
                          <div className="design-title">
                            <div className="text-block-5">
                              Design Your Flag
                            </div>
                          </div>
                          <div className="design-types">
                            <DownloadTemplate iconSrc={ICONS.designTemplate} />
                            <div
                              className="design-option"
                              data-fc-option=""
                              data-fc-type="design"
                              data-fc-id="hire"
                              data-fc-name="Hire Design Service"
                              data-fc-price="75"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ICONS.designHire}
                                loading="lazy"
              decoding="async"
                                alt=""
                                className="image-5"
                              />
                              <div className="div-block-8">
                                <div>
                                  <div className="text-block-15">
                                    Hire Design Service
                                  </div>
                                  <div className="text-block-17">+€75.00</div>
                                </div>
                                <div className="check-box">
                                  <div className="text-block-22">✓</div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </Configurator>

        <div className="section_product-feature">
          <div className="container-large">
            <div className="padding-global">
              <div className="product-feature">
                <div className="product-feature-details">
                  <div className="text-block-23">{featureHeading}</div>
                  {featureBody && (
                    <div className="text-block-24">{featureBody}</div>
                  )}
                  {flag.slug === "beach-flags" && (
                    <div className="materials_block">
                      <div className="overline is-black">The Two Materials</div>
                      <div className="materials_grid">
                        {MATERIALS.map((m) => (
                          <div key={m.title} className="material_card">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={m.image}
                              loading="lazy"
              decoding="async"
                              alt={m.title}
                              className="material_img"
                            />
                            <h3 className="material_title">{m.title}</h3>
                            <p className="material_desc text-size-regular">
                              {m.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {flag.slug === "beach-flags" ? (
                    <div className="comparison_block">
                      <div className="text-block-25">Comparison Table</div>
                      <div className="comparison_table-wrap">
                        <table className="comparison_table">
                          <thead>
                            <tr>
                              <th />
                              <th scope="col">Hemptex®</th>
                              <th scope="col">CiCLO®</th>
                            </tr>
                          </thead>
                          <tbody>
                            {COMPARISON.map((row) => (
                              <tr key={row.label}>
                                <th scope="row">{row.label}</th>
                                <td>{row.hemptex}</td>
                                <td>{row.ciclo}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    features.length > 0 && (
                      <>
                        <div className="text-block-25">Product Features:</div>
                        <div className="product_feature">
                          {features.map((f, i) => (
                            <div key={i} className="product_feature-list">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={featureIcon(f.label)}
                                loading="lazy"
              decoding="async"
                                alt=""
                              />
                              <div className="text-block-29">
                                {f.label && (
                                  <strong className="bold-text-6">
                                    {f.label}:
                                  </strong>
                                )}{" "}
                                {f.body}
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )
                  )}
                </div>
                <Configurator>
                  <div className="product-feature-shipping">
                    <div className="shipping-box">
                      <div className="show-detail">
                        <div className="div-block-12">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={ICONS.shipping} loading="lazy"
              decoding="async" alt="" />
                          <div className="text-block-26">Shipping</div>
                        </div>
                        <div className="toggle-box">
                          <div>^</div>
                        </div>
                      </div>
                      <div className="details">
                        <div className="text-block-27">
                          We ship worldwide using carbon-neutral carriers
                          whenever possible. Each flag is made to order,
                          ensuring minimal waste and tailored quality.
                        </div>
                        <div className="text-block-28 is-bold">
                          • Benelux shipping: 3 working days
                        </div>
                        <div className="text-block-28 is-16">
                          • Standard EU shipping: 7–10 business days
                          <br />• International shipping: 10–14 business days
                          <br />• Express options available at checkout
                          <br />• Ships in 100% compostable packaging
                        </div>
                      </div>
                    </div>
                    <div className="return-box">
                      <div className="show-detail">
                        <div className="div-block-12">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={ICONS.returns} loading="lazy"
              decoding="async" alt="" />
                          <div className="text-block-26">Returns</div>
                        </div>
                        <div className="toggle-box">
                          <div>^</div>
                        </div>
                      </div>
                      <div className="details">
                        <div className="text-block-27 has-line">
                          Ready-to-order products can be returned within 14
                          days of delivery.
                          <br />
                          <br />
                          Custom-made products are non-returnable unless
                          there&apos;s an error on our part — in which case
                          we&apos;ll gladly remake the item upon receiving
                          proof.
                        </div>
                      </div>
                    </div>
                  </div>
                </Configurator>
              </div>
            </div>
          </div>
        </div>

        <section className="section_faq is_quote">
          <div className="container-large">
            <div className="padding-global">
              <div className="header_wrapper is-faq">
                <h2 className="heading-style-h2">
                  Frequently Asked{" "}
                  <span className="w_line">Questions</span>
                </h2>
              </div>
              <div className="faq_container">
                <div className="w-dyn-list">
                  <div role="list" className="faq_lists w-dyn-items">
                    {FAQS.map((faq, i) => (
                      <div key={i} role="listitem" className="w-dyn-item">
                        <div className="faq w-dropdown">
                          <div className="faq_toggle w-dropdown-toggle">
                            <div>{faq.q}</div>
                            <div className="faq_arrow">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ICONS.faqPlus}
                                loading="lazy"
              decoding="async"
                                alt=""
                                className="faq_plus"
                                style={{ opacity: 1 }}
                              />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ICONS.faqMinus}
                                loading="lazy"
              decoding="async"
                                alt=""
                                className="faq_minus"
                                style={{ opacity: 0 }}
                              />
                            </div>
                          </div>
                          <nav
                            className="faq_contents w-dropdown-list"
                            style={{ height: 0 }}
                          >
                            <div className="faq_contents-wrapper">
                              <div
                                className="faq_rt w-richtext"
                                dangerouslySetInnerHTML={{ __html: faq.a }}
                              />
                            </div>
                          </nav>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section_lists">
          <div className="container-large">
            <div className="padding-global">
              <div className="block_container">
                <div className="lists_grid">
                  {[
                    {
                      title: "Built to Last",
                      body: "From weaving in Germany to assembly in Austria and the Netherlands, every stage of Better Flags' production is transparent and documented.",
                      icon: (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="35"
                          height="35"
                          viewBox="0 0 35 35"
                          fill="none"
                        >
                          <path
                            opacity="0.983"
                            fillRule="evenodd"
                            clipRule="evenodd"
                            d="M13.4326 0.991211C18.7881 1.16043 22.6846 3.60998 25.1221 8.33984C28.8724 9.72036 31.5042 12.2611 33.0176 15.9619C34.5883 20.4408 34.0414 24.6336 31.377 28.54C28.3503 32.3938 24.3741 34.1597 19.4482 33.8379C14.8898 33.2523 11.4604 30.985 9.16016 27.0361C8.84905 26.414 8.57562 25.7759 8.33984 25.1221C3.68816 22.7436 1.23861 18.9269 0.991211 13.6719C1.22158 8.34265 3.7053 4.49175 8.44238 2.11914C10.0445 1.42784 11.708 1.05187 13.4326 0.991211ZM20.6787 7.62207C22.1523 7.6503 23.5878 7.90098 24.9854 8.37402C25.4151 9.21888 25.6999 10.1075 25.8398 11.04C23.2529 9.72569 20.5527 9.44084 17.7393 10.1855C13.21 11.6846 10.5782 14.795 9.84375 19.5166C9.60217 21.7494 10.001 23.8571 11.04 25.8398C10.1091 25.7005 9.22045 25.4157 8.37402 24.9854C6.90683 20.2056 7.76132 15.899 10.9375 12.0654C13.562 9.22086 16.809 7.73972 20.6787 7.62207ZM26.0107 11.2451C28.619 12.7273 30.3622 14.9148 31.2402 17.8076C32.28 22.321 31.0838 26.115 27.6514 29.1895C24.2138 31.7866 20.4768 32.3107 16.4404 30.7617C14.2092 29.7497 12.4774 28.1887 11.2451 26.0791C15.7363 26.7505 19.5986 25.4973 22.832 22.3193C25.6689 19.1508 26.7284 15.4594 26.0107 11.2451Z"
                            fill="white"
                          />
                        </svg>
                      ),
                    },
                    {
                      title: "Sustainable and Traceable",
                      body: "All Better Flags are made from polyester enhanced with CiCLO®, sourced responsibly and exclusively from European suppliers.",
                      icon: (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="35"
                          height="35"
                          viewBox="0 0 35 35"
                          fill="none"
                        >
                          <path
                            opacity="0.985"
                            fillRule="evenodd"
                            clipRule="evenodd"
                            d="M3.58887 3.58887C7.19325 3.69242 10.4061 4.84314 13.2275 7.04102C15.8 9.3949 17.2128 12.323 17.4658 15.8252C18.0094 10.279 20.8805 6.53065 26.0791 4.58008C27.784 3.98452 29.5386 3.65412 31.3428 3.58887C31.2392 7.19318 30.0885 10.4061 27.8906 13.2275C25.5408 15.8093 22.6127 17.2106 19.1064 17.4316C15.9545 17.7609 12.9696 17.2141 10.1514 15.791C7.26407 14.0186 5.33863 11.5006 4.375 8.2373C3.91344 6.72117 3.65139 5.17169 3.58887 3.58887Z"
                            fill="white"
                          />
                          <path
                            opacity="0.985"
                            fillRule="evenodd"
                            clipRule="evenodd"
                            d="M3.58887 17.4658C7.32771 17.5457 10.6317 18.7649 13.501 21.123C15.8977 23.4679 17.2192 26.3276 17.4658 29.7021C17.9519 24.248 20.7318 20.5224 25.8057 18.5254C27.5928 17.8603 29.4385 17.5072 31.3428 17.4658C31.2208 21.1715 30.0018 24.4528 27.6855 27.3096C25.7234 29.3903 23.3194 30.6549 20.4736 31.1035C17.5446 31.5793 14.6735 31.3515 11.8604 30.4199C8.70181 29.1754 6.43452 26.9994 5.05859 23.8916C4.1635 21.8429 3.67359 19.701 3.58887 17.4658Z"
                            fill="white"
                          />
                        </svg>
                      ),
                    },
                    {
                      title: "Planet Friendly",
                      body: "Designed for a lifetime of use, Better Flags biodegrade naturally within approximately three years once discarded.",
                      icon: (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="35"
                          height="35"
                          viewBox="0 0 35 35"
                          fill="none"
                        >
                          <path
                            opacity="0.98"
                            fillRule="evenodd"
                            clipRule="evenodd"
                            d="M16.646 1.74283C22.3794 1.65321 26.9481 3.88628 30.3521 8.44205C33.3691 13.0419 33.9616 17.9411 32.1294 23.1393C29.939 28.3659 26.0767 31.613 20.5425 32.8805C14.8612 33.8121 9.99638 32.2513 5.94779 28.1979C2.44689 24.2329 1.14806 19.6299 2.05131 14.3893C3.56485 8.02225 7.47275 3.95486 13.7749 2.18716C14.7316 1.97103 15.6887 1.82291 16.646 1.74283ZM20.3374 4.34048C22.6505 4.87599 24.69 5.92417 26.4556 7.48502C27.2975 9.35041 27.2292 11.1733 26.2505 12.9538C25.7054 14.4043 25.8421 15.7943 26.6607 17.1237C27.1477 18.0648 27.7743 18.8965 28.5406 19.6188C28.8665 19.832 29.2083 19.8775 29.566 19.7555C29.9278 19.3821 30.3379 19.0745 30.7964 18.8327C30.1897 23.6681 27.7288 27.2342 23.4136 29.5309C22.714 29.8637 21.9962 30.1485 21.2603 30.3854C21.3392 29.9524 21.4988 29.5423 21.7388 29.1549C21.9439 28.8587 22.149 28.5625 22.354 28.2663C23.1495 27.4023 23.9699 26.5593 24.815 25.737C25.8971 24.2668 25.5895 23.1844 23.8921 22.4899C23.2272 22.2521 22.5436 22.0926 21.8413 22.0114C21.4395 21.9071 21.1091 21.6906 20.8501 21.362C20.4913 20.5579 20.0812 19.7831 19.6197 19.0377C18.9819 18.2062 18.1388 17.7732 17.0904 17.7389C15.968 17.914 14.8401 17.9709 13.7066 17.9098C13.0257 17.8266 12.513 17.4961 12.1685 16.9186C12.0152 16.3071 11.8784 15.6918 11.7583 15.0729C11.5514 14.6594 11.278 14.2948 10.938 13.9792C10.4391 12.9333 10.7468 12.2725 11.8609 11.9967C12.1481 12.0279 12.4216 12.1077 12.6812 12.236C13.285 12.6062 13.923 12.9025 14.5953 13.1247C15.5383 13.185 16.0738 12.7407 16.2017 11.7917C16.2701 10.6979 16.3384 9.60416 16.4068 8.51041C16.5384 7.59706 16.9599 6.85652 17.6714 6.28873C18.1612 6.03437 18.6625 5.80651 19.1753 5.60513C19.695 5.30207 20.0823 4.88053 20.3374 4.34048ZM4.68314 13.2272C5.20644 16.2908 6.84706 18.5353 9.60502 19.9606C10.3047 20.2589 10.9542 20.6349 11.5533 21.0885C11.6346 21.3538 11.6802 21.6273 11.69 21.9088C11.7611 22.7755 11.7726 23.6414 11.7242 24.5065C11.7472 25.4981 12.2029 26.2159 13.0913 26.6598C14.0219 27.0504 14.8535 27.586 15.5865 28.2663C16.0368 29.0708 16.2305 29.9366 16.1675 30.8639C10.8111 30.1206 7.06273 27.2724 4.9224 22.319C3.79032 19.3154 3.71057 16.2848 4.68314 13.2272Z"
                            fill="white"
                          />
                        </svg>
                      ),
                    },
                    {
                      title: "Awarded & Certified",
                      body: "Better Flags materials meet global standards for environmental responsibility, and carry OEKO-TEX® ECO PASSPORT certification.",
                      icon: (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="35"
                          height="35"
                          viewBox="0 0 35 35"
                          fill="none"
                        >
                          <g clipPath="url(#clip0_8967_398)">
                            <path
                              opacity="0.98"
                              fillRule="evenodd"
                              clipRule="evenodd"
                              d="M-0.0341797 14.9368C-0.0341797 13.957 -0.0341797 12.9772 -0.0341797 11.9974C0.133496 11.6162 0.42972 11.3998 0.854492 11.348C1.53809 11.3024 2.22168 11.3024 2.90527 11.348C3.95291 11.388 4.87576 11.7412 5.67383 12.4075C5.84126 11.8742 5.96659 11.3273 6.0498 10.7669C3.70506 10.3704 2.32648 9.00324 1.91406 6.66535C1.92319 5.39758 2.15106 4.16711 2.59766 2.97395C2.82566 2.69272 3.12188 2.55601 3.48633 2.56379C4.37544 2.73195 5.25272 2.94842 6.11816 3.21321C8.21249 4.26834 9.11258 5.96593 8.81836 8.30598C8.23464 10.6322 7.75612 12.9792 7.38281 15.347C7.1843 19.0633 8.65402 21.9002 11.792 23.8577C13.1283 24.4689 14.4728 25.0614 15.8252 25.6351C16.1271 25.8514 16.2866 26.1476 16.3037 26.5238C16.224 27.5832 16.0303 28.6199 15.7227 29.6341C14.8925 31.4077 13.4911 32.3192 11.5186 32.3685C10.6462 32.3221 9.78024 32.2195 8.9209 32.0609C8.69976 31.9679 8.52886 31.8198 8.4082 31.6165C8.28119 30.3854 8.41791 29.1777 8.81836 27.9935C9.22831 27.0139 9.90056 26.2734 10.835 25.7718C10.4187 25.5353 10.0199 25.2732 9.63867 24.9857C8.82752 25.602 7.92743 26.0463 6.93848 26.3187C5.18381 26.6074 3.71409 26.0947 2.5293 24.7806C2.04662 24.0926 1.5909 23.3862 1.16211 22.6614C0.953169 22.1036 1.07849 21.6364 1.53809 21.2601C2.18766 20.8555 2.84847 20.4681 3.52051 20.098C4.2392 19.7869 4.99116 19.6274 5.77637 19.6195C5.67885 19.3382 5.5877 19.0534 5.50293 18.765C3.505 18.9672 1.89855 18.2836 0.683594 16.7142C0.345929 16.154 0.106671 15.5616 -0.0341797 14.9368Z"
                              fill="white"
                            />
                            <path
                              opacity="0.98"
                              fillRule="evenodd"
                              clipRule="evenodd"
                              d="M34.9658 11.9966C34.9658 12.9764 34.9658 13.9563 34.9658 14.9361C34.4768 16.9403 33.2236 18.1822 31.2061 18.6616C30.6123 18.6731 30.0199 18.7073 29.4287 18.7642C29.332 19.0314 29.2636 19.3048 29.2236 19.5845C30.1727 19.554 31.0613 19.7705 31.8896 20.2339C32.535 20.6287 33.1615 21.0503 33.7695 21.4986C33.9169 21.7557 33.9625 22.0292 33.9062 22.3189C33.5146 23.1708 33.0361 23.9684 32.4707 24.7114C30.9824 26.2769 29.2165 26.6985 27.1729 25.9761C26.5513 25.6502 25.9474 25.297 25.3613 24.9165C24.9693 25.2437 24.5478 25.5285 24.0967 25.771C25.1779 26.3489 25.8956 27.2262 26.25 28.4029C26.5158 29.4124 26.6297 30.4378 26.5918 31.479C26.4988 31.7002 26.3507 31.8711 26.1475 31.9917C25.0262 32.2743 23.887 32.3882 22.7295 32.3335C20.5149 31.8962 19.2274 30.5631 18.8672 28.3345C18.7846 27.731 18.7049 27.1272 18.6279 26.523C18.6439 26.1493 18.8033 25.8531 19.1064 25.6343C20.4589 25.0606 21.8033 24.4682 23.1396 23.857C26.2776 21.8994 27.7473 19.0625 27.5488 15.3462C27.1843 12.9992 26.7058 10.675 26.1133 8.37356C25.7984 6.00654 26.6985 4.28616 28.8135 3.21242C29.6792 2.94756 30.5565 2.73109 31.4453 2.56301C31.8784 2.55153 32.1974 2.73382 32.4023 3.10989C32.6397 3.94526 32.8448 4.78837 33.0176 5.63918C33.141 7.84302 32.2181 9.4267 30.249 10.3902C29.804 10.5583 29.3483 10.6837 28.8818 10.7661C28.965 11.3265 29.0904 11.8734 29.2578 12.4068C30.0926 11.703 31.061 11.3498 32.1631 11.3472C32.8011 11.3016 33.4392 11.3016 34.0771 11.3472C34.4775 11.4323 34.7738 11.6488 34.9658 11.9966Z"
                              fill="white"
                            />
                            <path
                              opacity="0.981"
                              fillRule="evenodd"
                              clipRule="evenodd"
                              d="M17.3293 7.07513C17.7445 7.06057 18.0749 7.22005 18.3205 7.55365C18.8578 8.77612 19.4388 9.97241 20.0637 11.1425C21.3299 11.3745 22.6059 11.5567 23.8918 11.6894C24.4457 11.7649 24.742 12.0839 24.7805 12.6464C24.7392 12.8231 24.6823 12.994 24.6096 13.1591C23.6053 14.0951 22.6255 15.0521 21.6702 16.0302C21.6246 16.1897 21.6246 16.3492 21.6702 16.5087C21.9043 17.6795 22.1208 18.853 22.3196 20.0292C22.3425 20.5311 22.1146 20.85 21.636 20.9863C21.4016 21.0342 21.1737 21.0114 20.9524 20.9179C19.817 20.2647 18.6662 19.6381 17.5002 19.038C16.3245 19.6544 15.1511 20.2811 13.9797 20.9179C13.2106 21.1371 12.7549 20.8523 12.6125 20.0634C12.901 18.7238 13.1403 17.3794 13.3303 16.0302C12.4183 15.0726 11.4612 14.1612 10.4592 13.2958C10.0746 12.6836 10.1771 12.1709 10.7668 11.7577C12.165 11.5916 13.555 11.3865 14.9368 11.1425C15.5483 9.90801 16.1521 8.66613 16.7483 7.41693C16.9213 7.25266 17.115 7.13871 17.3293 7.07513Z"
                              fill="white"
                            />
                          </g>
                          <defs>
                            <clipPath id="clip0_8967_398">
                              <rect width="35" height="35" fill="white" />
                            </clipPath>
                          </defs>
                        </svg>
                      ),
                    },
                  ].map((card) => (
                    <div key={card.title} className="list_card">
                      <div className="embed_icon w-embed">{card.icon}</div>
                      <h2 className="heading-20">{card.title}</h2>
                      <p className="body_text is-white">{card.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <Footer />
      </main>

      <QuoteWidget flagName={flag.name} flagSlug={flag.slug} />

      <style>{`
        .banner-image {
          width: 80px; height: 80px; object-fit: contain;
        }
        .model-option .sizeimage,
        .spec-option .sizeimage {
          max-width: 100%; max-height: 120px;
          width: auto; height: auto; object-fit: contain;
        }
        .config-options .image,
        .accessories-option .image {
          max-width: 100%; max-height: 64px;
          width: auto; height: auto; object-fit: contain;
        }
        .accessories-option .accessories-image {
          width: 100%; height: 100px;
          object-fit: contain;
          background: #f5f5f5;
          border-radius: 8px;
          padding: 8px;
          margin-bottom: 12px;
        }
        .accessories-option .text-block-13 {
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 14px;
          font-weight: 600;
          color: #2c2421;
          line-height: 1.3;
          margin-bottom: 8px;
          min-height: 36px;
        }
        .accessories-option .price-container {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
        }
        .accessories-option .accessories-price {
          color: #5757DB;
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 14px;
          font-weight: 700;
          white-space: nowrap;
        }
        .accessories-option .accessory-stepper {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .accessories-option .accessory-step {
          width: 20px; height: 20px;
          padding: 0;
          background: rgba(87, 87, 219, 0.12);
          color: #5757DB;
          border: none;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 14px;
          font-weight: 600;
          line-height: 1;
          cursor: pointer;
          transition: background 0.2s ease;
        }
        .accessories-option .accessory-step:hover {
          background: rgba(87, 87, 219, 0.24);
        }
        .accessories-option .accessory-qty {
          min-width: 13px;
          text-align: center;
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 13px;
          font-weight: 700;
          color: #2c2421;
          font-variant-numeric: tabular-nums;
        }
        .accessories-option {
          display: flex; flex-direction: column;
          background: #fff;
          padding: 12px;
        }
        .design-option .image-5 {
          max-width: 32px; max-height: 32px;
        }
        /* Two equal, fixed-size tiles in the row; full-width when they stack
           on mobile (the bundled CSS switches .design-types to column). */
        .design-types > .design-option {
          flex: 1 1 0;
          min-width: 0;
        }
        .quanitity-box .image-6 {
          max-height: 24px; width: auto; height: auto;
        }
        .microplastic-tag img,
        .tag-box img,
        .div-block-7 > img,
        .div-block-6 > img {
          max-width: 20px; max-height: 20px;
        }
        .product_feature-list > img {
          width: 32px; height: 32px;
          flex-shrink: 0;
          object-fit: contain;
        }
        /* Slightly smaller than the bundled 580x700 — same layout. */
        .image-container { width: 100%; max-width: 520px; height: 624px; }
        .image-wrapper {
          display: flex; flex-direction: column; gap: 16px;
        }

        .model-option,
        .spec-option,
        .spec-quantity-pricing-option,
        .config-options,
        .accessories-option,
        .design-option {
          transition: all 0.3s ease;
          border: 2px solid transparent;
          cursor: pointer;
          position: relative;
        }
        .spec-quantity-pricing-option { border-width: 1px; }
        .model-option:hover,
        .spec-option:hover,
        .config-options:hover,
        .accessories-option:hover,
        .design-option:hover {
          border: 2px solid rgba(87, 87, 219, 0.5);
          box-shadow: 0 0 12px rgba(87, 87, 219, 0.4);
        }
        .spec-quantity-pricing-option:hover {
          border: 1px solid rgba(87, 87, 219, 0.5);
          background-color: rgba(87, 87, 219, 0.05);
          box-shadow: 0 0 12px rgba(87, 87, 219, 0.4);
        }
        .model-option.selected,
        .spec-option.selected,
        .spec-quantity-pricing-option.selected,
        .config-options.selected,
        .accessories-option.selected,
        .design-option.selected {
          background-color: rgba(87, 87, 219, 0.05);
          border: 2px solid #5757DB;
        }
        .spec-quantity-pricing-option.selected { border-width: 1px; }

        /* Delivery cards: keep the bundled CSS's 1.5px grey border so the
           Express tile is visible, only override the colour on hover and
           when selected. */
        .bf-dopt:hover {
          border-color: rgba(87, 87, 219, 0.5);
          box-shadow: 0 0 12px rgba(87, 87, 219, 0.4);
        }
        .bf-dopt.selected {
          background-color: rgba(87, 87, 219, 0.05);
          border-color: #5757DB;
        }

        /* Hire Design Service: when the tile is selected, fill the small
           check-box square with blue so the white ✓ inside is readable. */
        .design-option .check-box {
          background-color: transparent;
          transition: background-color 0.25s ease;
        }
        .design-option.selected .check-box {
          background-color: #5757DB;
        }

        /* Custom Quantity: collapse the input + submit until the user
           opens the tile, mirroring the live design. */
        #custom-quantity { margin-bottom: 12px; }
        #custom-quantity .custom-box {
          display: none;
        }
        #custom-quantity.selected .custom-box {
          display: flex;
        }

        /* Keep the product image pinned in the viewport while the configurator
           column scrolls. The parent .product-main-container is a CSS grid, so
           grid items stretch to the full row height by default — that leaves a
           sticky child no room to move. align-self: start sizes the wrapper to
           its own content so sticky can take effect within the grid track. */
        .image-wrapper {
          position: sticky;
          top: 20px;
          z-index: 99;
          align-self: start;
        }
        /* Below 992px the grid collapses to a single column (image stacked
           above the configurator), so pinning would cover the form. Let it
           scroll normally there. */
        @media screen and (max-width: 991px) {
          .image-wrapper { position: static; }
        }

        .bf-arrow {
          position: absolute; top: 50%; transform: translateY(-50%);
          background: rgba(255,255,255,.85); border: none; border-radius: 50%;
          width: 36px; height: 36px; font-size: 22px; color: #333;
          cursor: pointer; z-index: 10; display: flex; align-items: center;
          justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,.15);
          transition: all .2s ease;
        }
        .bf-arrow:hover { background:#fff; transform: translateY(-50%) scale(1.1); }
        .bf-arrow-l { left: 10px; } .bf-arrow-r { right: 10px; }
        .more-image { cursor: pointer; transition: all .2s ease; border: 2px solid transparent; border-radius: 6px; }
        .more-image.is-active { border-color: #5D4EFF; box-shadow: 0 0 0 2px rgba(93,78,255,.3); }

        /* Quantity tier cards in "not ready" state: customer hasn't picked
           enough (model + material + routing + size) to know which price
           module applies, so we show a "—" placeholder and grey the card
           out so it can't be clicked yet. */
        .spec-quantity-pricing-option.is-disabled {
          opacity: 0.45;
          pointer-events: none;
          filter: grayscale(0.4);
        }
        .spec-quantity-pricing-option.is-disabled .quantityprice {
          color: #b8aea7;
        }
        .spec-quantity-pricing-option.is-disabled .text-block-49,
        .spec-quantity-pricing-option.is-disabled .discount {
          visibility: hidden;
        }

        /* Material Select — image-forward cards (the fabric image is the
           hero). Two cards locked SIDE BY SIDE (left/right), never stacked
           up/down: force the material container to a fixed 2-col grid. The
           bundled .model-option pins height:196px + fixed width + center
           alignment, so override all of it. */
        .collection-list-5:has(.material-option),
        .model-types:has(.material-option) {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
        }
        .material-option {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          justify-content: flex-start;
          gap: 12px;
          width: 100%;
          height: auto;
          padding: 12px;
          text-align: left;
          overflow: visible;
          background: #fff;
          border: 1.5px solid #e7e2da;
          border-radius: 16px;
          position: relative;
        }
        /* The hero image: large, fills the card width. */
        .material-option .material-image {
          display: block;
          width: 100%;
          aspect-ratio: 4 / 3;
          object-fit: cover;
          border-radius: 12px;
          transition: transform 0.25s ease, box-shadow 0.25s ease;
        }
        .material-option:hover .material-image {
          transform: translateY(-2px);
          box-shadow: 0 8px 22px rgba(0, 0, 0, 0.14);
        }
        /* Clear selected state: brand-purple check badge over the image. */
        .material-option.selected::after {
          content: "✓";
          position: absolute;
          top: 18px;
          right: 18px;
          width: 26px;
          height: 26px;
          border-radius: 50%;
          background: #5757db;
          color: #fff;
          font-size: 14px;
          font-weight: 700;
          line-height: 26px;
          text-align: center;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
        }
        /* Resilient material name: the hero image already shows the brand name,
           so keep the text label in the DOM but visually hidden (searchable,
           translatable, screen-reader readable) without re-showing a title. */
        .material-option .material-name {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0 0 0 0);
          white-space: nowrap;
          border: 0;
        }
        .material-option .actual-size {
          font-size: 0.8rem;
          color: #7e6f67;
          line-height: 1.4;
        }
        /* Learn More — a plain clickable text link, not a button. */
        .material-option .material-learn-more {
          align-self: flex-start;
          margin-top: 16px;
          padding: 0;
          background: none;
          border: 0;
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 13px;
          font-weight: 600;
          color: #5757DB;
          text-decoration: underline;
          text-underline-offset: 3px;
          transition: color 0.2s ease;
        }
        .material-option .material-learn-more:hover {
          color: #3d3da8;
        }

        /* Delivery Routing reveal: only visible after CiCLO® is picked. */
        #deliverySection.is-hidden { display: none; }

        /* Highlight the cost-effective Chinese option until the user picks
           the alternative. The :has() rule below dims this marker when the
           other (non-cost-effective) card becomes the active selection so
           the chosen card stands alone. */
        .bf-dopt.bf-cost-effective {
          border-color: #2e8b57;
          background-color: rgba(46, 139, 87, 0.05);
        }
        .bf-dopt.bf-cost-effective:hover {
          border-color: #2e8b57;
          box-shadow: 0 0 12px rgba(46, 139, 87, 0.35);
        }
        .bf-dopt.bf-cost-effective.selected {
          border-color: #2e8b57;
          background-color: rgba(46, 139, 87, 0.1);
        }
        /* When a non-cost-effective routing option is selected, reset the
           cost-effective card back to neutral and hide its badge. */
        .bf-do:has(.bf-dopt.selected:not(.bf-cost-effective))
          .bf-cost-effective {
          border-color: #e0e0e0;
          background-color: transparent;
        }
        .bf-do:has(.bf-dopt.selected:not(.bf-cost-effective))
          .bf-cost-effective:hover {
          border-color: rgba(87, 87, 219, 0.5);
          box-shadow: 0 0 12px rgba(87, 87, 219, 0.4);
        }
        .bf-do:has(.bf-dopt.selected:not(.bf-cost-effective))
          .bf-cost-effective
          .bf-bgd {
          display: none;
        }

        .show-detail { transition: transform 0.3s ease; cursor: pointer; }
        .show-detail:hover { transform: scale(1.03) translateY(-4px); }
        .details { visibility: hidden; max-height: 0; overflow: hidden; transition: max-height 0.3s ease, visibility 0.3s ease; }
        .details.active { visibility: visible; max-height: 500px; }
        .toggle-box { transform: rotate(180deg); transition: transform 0.3s ease; cursor: pointer; }
        .show-detail.active .toggle-box { transform: rotate(0deg); }

        /* ===== Step accordion (fold-by-steps) ===================================
           The Configurator client island moves each [data-step] section into a
           single .bf-steps stack and wraps it in an identical .bf-step card
           (heading > button toggle + collapsible region). All visual state
           (complete / active-open / locked) is driven purely by classes on
           .bf-step, so sizing & spacing can't drift per card.

           Design tokens (defined once on .bf-steps):
             --bf-radius  one border-radius      --bf-gap     one vertical gap
             --bf-pad-x/y one padding scale       --bf-shadow  one shadow
           Height is animated with the grid-template-rows 0fr→1fr trick so it
           works with auto-height content (incl. the Custom Quantity reveal). */
        .bf-steps {
          --bf-radius: 14px;
          --bf-pad-x: 18px;
          --bf-pad-y: 16px;
          --bf-gap: 12px;
          --bf-shadow: 0 1px 2px rgba(44, 36, 33, 0.05);
          --bf-border: #e7e2da;
          --bf-accent: #5757db;
          --bf-ink: #2c2421;
          --bf-muted: #a89c93;

          display: flex;
          flex-direction: column;
          gap: var(--bf-gap);
          width: 100%;
          max-width: 720px;
          margin-inline: auto;
          align-self: stretch;
          min-width: 0;
        }
        /* Every card: one width, one radius, one shadow. box-sizing keeps the
           border inside the shared width so all cards align edge-to-edge. */
        .bf-step {
          width: 100%;
          box-sizing: border-box;
          border: 1px solid var(--bf-border);
          border-radius: var(--bf-radius);
          background: #fff;
          box-shadow: var(--bf-shadow);
          transition: border-color 0.25s ease, box-shadow 0.25s ease,
            opacity 0.25s ease;
        }
        .bf-step.is-open {
          border-color: var(--bf-accent);
          box-shadow: 0 0 0 3px rgba(87, 87, 219, 0.08);
        }
        .bf-step-heading { margin: 0; font-size: inherit; font-weight: inherit; }
        .bf-step-head {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 100%;
          box-sizing: border-box;
          padding: var(--bf-pad-y) var(--bf-pad-x);
          background: transparent;
          border: none;
          border-radius: var(--bf-radius);
          text-align: left;
          font-family: inherit;
          cursor: pointer;
          transition: background 0.2s ease;
        }
        .bf-step-head:hover {
          background: rgba(87, 87, 219, 0.04);
        }
        .bf-step-head:focus-visible {
          outline: 2px solid var(--bf-accent);
          outline-offset: -2px;
        }

        /* Flag-pennant step marker: a pole (::before) flying a swallowtail
           pennant (::after) that carries the step number. Pseudo-elements sit
           at z-index:-1 inside the badge's own stacking context, so the digit /
           ✓ (the element's text) always paints on top. Same ~28px footprint as
           the old circle, so the header layout is untouched. */
        .bf-step-num {
          flex: 0 0 auto;
          position: relative;
          z-index: 0;
          width: 30px;
          height: 28px;
          padding-left: 3px;
          box-sizing: border-box;
          color: var(--bf-muted);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: 700;
          line-height: 1;
          transition: color 0.25s ease;
        }
        /* Pole */
        .bf-step-num::before {
          content: "";
          position: absolute;
          z-index: -1;
          left: 2px;
          top: 1px;
          width: 3px;
          height: 26px;
          border-radius: 2px;
          background: #d8cfc4;
          transition: background 0.25s ease;
        }
        /* Pennant — rectangle with a swallowtail notch cut into the fly edge */
        .bf-step-num::after {
          content: "";
          position: absolute;
          z-index: -1;
          left: 4px;
          top: 4px;
          width: 23px;
          height: 20px;
          background: #f0ebe3;
          clip-path: polygon(0 0, 100% 0, 80% 50%, 100% 100%, 0 100%);
          transform-origin: 0 50%;
          transition: background 0.25s ease, transform 0.25s ease;
        }
        /* Active (open, not yet done): tint the pennant + ink so the live step
           reads as "you are here" without changing size. */
        .bf-step.is-open:not(.is-complete) .bf-step-num { color: var(--bf-accent); }
        .bf-step.is-open:not(.is-complete) .bf-step-num::after {
          background: rgba(87, 87, 219, 0.16);
        }
        /* Complete: pole + pennant fill accent, ✓ goes white. The subtle
           scale-up gives the flag a gentle "raised" beat on completion. */
        .bf-step.is-complete .bf-step-num { color: #fff; }
        .bf-step.is-complete .bf-step-num::before { background: var(--bf-accent); }
        .bf-step.is-complete .bf-step-num::after {
          background: var(--bf-accent);
          transform: scale(1.06);
        }

        .bf-step-titles {
          display: flex;
          flex-direction: column;
          gap: 2px;
          flex: 1 1 auto;
          min-width: 0;
        }
        .bf-step-title {
          font-size: 16px;
          font-weight: 700;
          line-height: 1.25;
          color: var(--bf-ink);
        }
        .bf-step-summary {
          font-size: 13px;
          font-weight: 600;
          line-height: 1.3;
          color: var(--bf-accent);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .bf-step-summary:empty { display: none; }

        /* Fixed right-aligned control column so Edit/chevron/lock line up
           across every card regardless of state. */
        .bf-step-control {
          flex: 0 0 auto;
          margin-left: auto;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
        }
        .bf-step-chev {
          display: inline-flex;
          line-height: 0;
          color: var(--bf-muted);
          transition: transform 0.25s ease, color 0.25s ease;
        }
        /* Flag faces right when collapsed; flips to face left when open. */
        .bf-step.is-open .bf-step-chev {
          transform: scaleX(-1);
          color: var(--bf-accent);
        }

        .bf-step-body {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 0.25s ease;
        }
        .bf-step.is-open .bf-step-body { grid-template-rows: 1fr; }
        .bf-step-body-inner {
          overflow: hidden;
          min-width: 0;
          opacity: 0;
          transition: opacity 0.2s ease;
        }
        .bf-step.is-open .bf-step-body-inner { opacity: 1; }
        .bf-step-body-inner > * { padding: 0 var(--bf-pad-x) var(--bf-pad-x); }

        /* Neutralise the bundled Webflow fixed widths (e.g. 584px) so step
           content can never dictate card width. */
        .bf-step .spec-is_enterprise,
        .bf-step .spec-custom-quantity-pricing-option,
        .bf-step #custom-quantity {
          width: 100%;
          max-width: 100%;
          box-sizing: border-box;
        }

        /* Model / Material / Size option grids: the bundled markup nests a grid
           (.model-types / .spec-types) around another grid (.collection-list-5),
           leaving the option cards pinned at a fixed 184px and dead space on the
           right. Flatten the outer wrapper to a full-width block, make the inner
           list the single responsive grid, and let the cards fill their tracks
           evenly. */
        .bf-step .model-types,
        .bf-step .spec-types {
          display: block;
          width: 100%;
          margin-bottom: 0;
        }
        .bf-step .collection-list-5 {
          width: 100%;
          grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        }
        .bf-step .model-option,
        .bf-step .spec-option {
          width: 100%;
          max-width: 100%;
          box-sizing: border-box;
        }

        /* The accordion header carries the step title, so hide the original
           in-section titles to avoid duplication. */
        .bf-step .model-title,
        .bf-step .spec-title,
        .bf-step .spec-quantity-title,
        .bf-step .config-title,
        .bf-step .accessories-title,
        .bf-step .design-title,
        .bf-step .bf-dt { display: none; }

        /* Design block is rendered directly (not an accordion step); keep it
           aligned with the step stack width. */
        .product-container > .design-container {
          width: 100%;
          max-width: 720px;
          margin-inline: auto;
        }

        @media screen and (max-width: 600px) {
          .bf-steps { --bf-pad-x: 14px; --bf-pad-y: 14px; }
          .bf-step-title { font-size: 15px; }
        }
      `}</style>
    </div>
  );
}
