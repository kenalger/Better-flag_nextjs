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
      <div className="global-styles w-embed" />
      <Navigation />
      <main className="main-wrapper">
        <Configurator>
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
                              <img src={tag.icon} loading="lazy" alt="" />
                              <div className="tag-name">
                                <strong>{tag.name}</strong>
                              </div>
                            </div>
                          ))}
                        </div>

                        {flag.models.length > 0 && (
                          <div id="Specs" className="model-container">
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

                        {flag.sizes.length > 0 && (
                          <div className="sepc-container">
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
                        )}

                        {flag.pricings.length > 0 && (
                          <>
                            <div className="spec-quantity-title">
                              <div className="text-block-5">
                                Quantity &amp; Pricing
                              </div>
                            </div>
                            <div className="spec-quantity-pricing-types">
                              <div role="list" className="collection-list-8">
                                {flag.pricings.map((p) => (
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
                          </>
                        )}

                        {flag.configurations.length > 0 && (
                          <div className="config-container">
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
                        )}

                        <div
                          id="deliverySection"
                          data-express-fee="15"
                          className="bf-ds"
                        >
                          <h3 className="bf-dt">Delivery</h3>
                          <div className="bf-do">
                            <div
                              data-delivery="standard"
                              className="bf-dopt bf-dsel"
                              data-fc-option=""
                              data-fc-type="delivery"
                              data-fc-id="standard"
                              data-fc-name="Standard Production"
                            >
                              <div className="bf-dn">
                                <span>Standard Production</span>
                                <span className="bf-bg bf-bgd">Default</span>
                              </div>
                              <div className="bf-dd">
                                Premium route — Netherlands · 2–3 weeks
                              </div>
                            </div>
                            <div
                              data-delivery="express"
                              className="bf-dopt"
                              data-fc-option=""
                              data-fc-type="delivery"
                              data-fc-id="express"
                              data-fc-name="Express Production"
                              data-fc-price="15"
                            >
                              <div className="bf-dn">
                                <span>Express Production</span>
                                <span className="bf-bg bf-bge">Fast</span>
                              </div>
                              <div className="bf-dd">
                                CiCLO® sublimation — NL Partner · 3–5 working
                                days
                              </div>
                              <div className="bf-dp">+€15.00</div>
                            </div>
                          </div>
                        </div>

                        {flag.accessories.length > 0 && (
                          <div className="accessories-container">
                            <div className="accessories-title">
                              <div className="text-block-5">
                                Add Accessories
                              </div>
                            </div>
                            <div role="list" className="collection-list w-dyn-items">
                                {flag.accessories.map((a) => (
                                  <div
                                    key={a.id}
                                    role="listitem"
                                    className="w-dyn-item"
                                  >
                                    <div
                                      className="accessories-option"
                                      data-fc-option=""
                                      data-fc-type="accessory"
                                      data-fc-id={a.id}
                                      data-fc-name={a.name}
                                      data-fc-price={a.discountedPrice ?? a.price ?? "0"}
                                      data-fc-image={a.imageUrl ?? ""}
                                    >
                                      {a.imageUrl && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          src={a.imageUrl}
                                          loading="lazy"
                                          alt={a.name}
                                          className="accessories-image"
                                        />
                                      )}
                                      <div className="text-block-13">
                                        {a.name}
                                      </div>
                                      <div className="price-container">
                                        <div className="accessories-price">
                                          {a.discountedPrice ?? a.price ?? "—"}
                                        </div>
                                        <div className="plus-icon">
                                          <div className="text-block-21">+</div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}

                        <div className="design-container">
                          <div className="design-title">
                            <div className="text-block-5">
                              Design Your Flag
                            </div>
                          </div>
                          <div className="design-types">
                            <div id="file-1" className="design-option">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ICONS.designTemplate}
                                loading="lazy"
                                alt=""
                                className="image-5"
                              />
                              <div>
                                <div className="text-block-15">
                                  Download Template
                                </div>
                                <div className="text-block-16">
                                  AI, PSD, PDF formats
                                </div>
                              </div>
                            </div>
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
                  {features.length > 0 && (
                    <>
                      <div className="text-block-25">Product Features:</div>
                      <div className="product_feature">
                        {features.map((f, i) => (
                          <div key={i} className="product_feature-list">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={featureIcon(f.label)}
                              loading="lazy"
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
                  )}
                </div>
                <Configurator>
                  <div className="product-feature-shipping">
                    <div className="shipping-box">
                      <div className="show-detail">
                        <div className="div-block-12">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={ICONS.shipping} loading="lazy" alt="" />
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
                          <img src={ICONS.returns} loading="lazy" alt="" />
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
                                alt=""
                                className="faq_plus"
                                style={{ opacity: 1 }}
                              />
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={ICONS.faqMinus}
                                loading="lazy"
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
                    },
                    {
                      title: "Sustainable and Traceable",
                      body: "All Better Flags are made from polyester enhanced with CiCLO®, sourced responsibly and exclusively from European suppliers.",
                    },
                    {
                      title: "Planet Friendly",
                      body: "Designed for a lifetime of use, Better Flags biodegrade naturally within approximately three years once discarded.",
                    },
                    {
                      title: "Awarded & Certified",
                      body: "Better Flags materials meet global standards for environmental responsibility, and carry OEKO-TEX® ECO PASSPORT certification.",
                    },
                  ].map((card) => (
                    <div key={card.title} className="list_card">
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
        }
        .accessories-option .accessories-price {
          color: #5757DB;
          font-family: Spacegrotesk, Arial, sans-serif;
          font-size: 16px;
          font-weight: 700;
        }
        .accessories-option .plus-icon {
          width: 28px; height: 28px;
          background: rgba(87, 87, 219, 0.12);
          color: #5757DB;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          font-weight: 600;
          line-height: 1;
        }
        .accessories-option {
          display: flex; flex-direction: column;
          background: #fff;
          padding: 12px;
        }
        .design-option .image-5 {
          max-width: 32px; max-height: 32px;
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
        .image-container { width: 100%; max-width: 580px; height: 700px; }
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

        .show-detail { transition: transform 0.3s ease; cursor: pointer; }
        .show-detail:hover { transform: scale(1.03) translateY(-4px); }
        .details { visibility: hidden; max-height: 0; overflow: hidden; transition: max-height 0.3s ease, visibility 0.3s ease; }
        .details.active { visibility: visible; max-height: 500px; }
        .toggle-box { transform: rotate(180deg); transition: transform 0.3s ease; cursor: pointer; }
        .show-detail.active .toggle-box { transform: rotate(0deg); }
      `}</style>
    </div>
  );
}
