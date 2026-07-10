import Image from "next/image";
import Link from "next/link";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ArrowIcon from "@/components/ArrowIcon";
import { listCustomFlags, listReadyToBuyProducts, formatPrice } from "@/lib/shop";
import CustomFlagHoverList from "./CustomFlagHoverList";

export const revalidate = 300;

export default async function Home() {
  const HERO_FLAG_ORDER = [
    "mast-flags",
    "vertical-banner",
    "facade-flags",
    "car-flags",
    "boat-flags",
  ];
  const orderRank = (slug: string) => {
    const i = HERO_FLAG_ORDER.indexOf(slug);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };

  const [featured, customFlags] = await Promise.all([
    listReadyToBuyProducts().then((p) => p.slice(0, 4)),
    listCustomFlags().then((f) =>
      f
        .slice()
        .sort((a, b) => orderRank(a.slug) - orderRank(b.slug))
        .slice(0, 5),
    ),
  ]);
  return (
    <div className="page-wrapper">
      <div className="global-styles w-embed" />
      <Navigation />
      <main className="main-wrapper">
        {/* Hero Section */}
        <section className="section_hero">
          <a href="#discover" className="scroll_more w-inline-block">
            <img
              src="/images/BF-CiCLO-Icon.svg"
              loading="lazy"
              decoding="async"
              alt="Better Flags | CiClO Flags"
              className="scroll_circle"
            />
            <img
              src="/images/BF-CiCLO-Icon_1.svg"
              loading="lazy"
              decoding="async"
              alt="Better Flags | CiClO Flags"
              className="scroll_circle-2"
            />
            <img
              src="/images/BF-CiCLO-Icon_2.svg"
              loading="lazy"
              decoding="async"
              alt="Better Flags | CiClO Flags"
              className="scroll_text"
            />
          </a>
          <div className="hero_banner">
            <Image
              src="/images/BF-CiCLO.png"
              fill
              priority
              quality={90}
              sizes="100vw"
              alt="Better Flags | CiCLO Flags | Latvian flag waving on a flagpole against a blue sky"
              className="hero_bg-image"
            />
          </div>
          <div className="container-large">
            <div className="padding-global">
              <div className="hero_container">
                <div className="hero_contant-wrapper">
                  <div className="overline">
                    Wave goodbye to microplastic pollution
                  </div>
                  <h1 className="heading-style-h1 text-color-alternate">
                    The only planet friendly{" "}
                    <span className="hero_w-line">polyester</span> flag on
                    earth.
                  </h1>
                  <div className="btn_group is-hero">
                    <div className="btn_wrapper">
                      <Link href="/custom-flags" className="button w-inline-block">
                        <div className="btn_text">buy Custom Flags</div>
                        <div className="embed_icon w-embed">
                          <ArrowIcon />
                        </div>
                        <div className="btn_overlay" />
                      </Link>
                    </div>
                    <div className="btn_wrapper">
                      <Link href="/ready-to-buy" className="button is-secondary w-inline-block">
                        <div className="btn_text">Shop Ready-to-Buy Flags</div>
                        <div className="btn_overlay" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Intro Section */}
        <section id="discover" className="section_intro">
          <div className="container-large">
            <div className="padding-global">
              <div className="intro_container">
                <div>
                  <div className="intro_header">
                    <div className="overline is-black">
                      Naturally biodegradable technology
                    </div>
                  </div>
                </div>
                <div className="intro_contents">
                  <h2 className="heading-style-h2">
                    Better Flags are simply{" "}
                    <span className="w_line">revolutionary.</span>
                  </h2>
                  <p className="text-size-regular">
                    Enhanced with <strong>CiCLO&reg;</strong>, we&apos;re
                    reinventing polyester flags. CiCLO is a groundbreaking,
                    Oeko-tex certified, and award-winning technology. It allows
                    our flags to biodegrade within three years after disposal.
                    Did we hear &ldquo;game changer&rdquo;? Yes, it is
                  </p>
                  <div className="btn_wrapper">
                    <Link href="/about" className="button w-inline-block">
                      <div className="btn_text">Discover Our Mission</div>
                      <div className="embed_icon w-embed">
                        <ArrowIcon />
                      </div>
                      <div className="btn_overlay" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Video Section */}
        <section className="section_video">
          <div className="video_container">
            <div className="video_wrapper">
              <div className="w-embed w-iframe">
                <iframe
                  style={{
                    width: "100%",
                    height: "100%",
                    position: "absolute",
                    top: 0,
                    left: 0,
                  }}
                  src="https://www.youtube.com/embed/OBuZVSFX4dQ?autoplay=1&loop=1&playlist=OBuZVSFX4dQ&rel=0&playsinline=1&controls=0"
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
            <img src="/images/BF-CiCLO-Icon_10.svg" loading="lazy"
              decoding="async" alt="Better Flags | CiClO Flags" className="video_el is-desk" />
            <img src="/images/BF-CiCLO-Icon_13.svg" loading="lazy"
              decoding="async" alt="Better Flags | CiClO Flags" className="video_el is-mob" />
          </div>
        </section>

        {/* Flags Section */}
        <section className="section_flag">
          <div className="container-large">
            <div className="padding-global">
              <div className="header_wrapper is-flags">
                <h2 className="heading-style-h2 text-color-alternate">
                  From Shelf to <span className="hero_w-line">Skyline</span>
                </h2>
                <p className="text-size-regular text-color-alternate">
                  Browse our ready-to-buy collection. The same properties as the
                  polyester flags you know, but biodegradable just like natural
                  fibers.
                </p>
              </div>
              <div className="flags_container">
                <div className="flags_collection w-dyn-list">
                  <div role="list" className="flags_collection-lists w-dyn-items">
                    {featured.map((p) => (
                      <div
                        key={p.id}
                        role="listitem"
                        className="flags_item w-dyn-item"
                      >
                        <Link
                          href={`/product/${p.slug}`}
                          className="flags_card w-inline-block"
                        >
                          <div className="flags_thumbnail-wrapper">
                            <div className="stock_img-thumbnail">
                              {p.imageUrl && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  alt={p.name}
                                  loading="lazy"
              decoding="async"
                                  src={p.imageUrl}
                                  className="stock_thumbnail"
                                />
                              )}
                            </div>
                          </div>
                          <div className="stock_details">
                            <h3 className="flag_name">{p.name}</h3>
                            <p className="text-size-regular">
                              {formatPrice(p.price.value, p.price.currency)}
                            </p>
                          </div>
                          <div className="flag_btn is-ab">
                            <div className="button is-line">
                              <div>view product</div>
                              <div className="embed_icon w-embed">
                                <ArrowIcon />
                              </div>
                            </div>
                          </div>
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flags_more">
                  <Link href="/ready-to-buy" className="button w-inline-block">
                    <div className="btn_text">Shop Ready-to-Buy flags</div>
                    <div className="embed_icon w-embed">
                      <ArrowIcon />
                    </div>
                    <div className="btn_overlay" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Custom Flags Section */}
        <section className="section_custom">
          <div className="container-large is-custom">
            <div className="padding-global is-custom">
              <div className="custom_flags-container">
                <div className="custom_flag-header">
                  <div className="overline">Custom Flags</div>
                  <p className="text-size-regular text-color-alternate">
                    Design your own flag with CiCLO&reg;&apos;s advanced
                    biodegradable technology. Your path to sustainable branding
                    starts here.
                  </p>
                </div>
                <div
                  className="custom_flag-cards"
                  style={{ position: "relative" }}
                >
                  <CustomFlagHoverList flags={customFlags} />
                  <div className="custom_flag_btn">
                    <Link
                      href="/custom-flags"
                      style={{ color: "rgb(255,255,255)" }}
                      className="button w-inline-block"
                    >
                      <div className="btn_text">VIEW ALL CUSTOM FLAGS</div>
                      <div className="embed_icon w-embed">
                        <ArrowIcon />
                      </div>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* More / United by a Common Cause */}
        <section className="section_more">
          <div className="more_container">
            <img
              src="/images/BF-CiCLO_2.png"
              loading="lazy"
              decoding="async"
              sizes="100vw"
              alt="Better Flags | CiCLO Flags | Crowd at an outdoor concert"
              srcSet="/images/BF-CiCLO_2-p-500.png 500w, /images/BF-CiCLO_2-p-800.png 800w, /images/BF-CiCLO_2-p-1080.png 1080w, /images/BF-CiCLO_2.png 1440w"
              className="more_banner"
            />
            <div className="more_details-container">
              <div className="more_details">
                <h1 className="heading-style-h2">United by a Common Cause</h1>
                <p className="text-size-medium">
                  Flags were once crafted from natural fibers. Think cotton and
                  wool. By the mid-20th century, our society turned to synthetics
                  &mdash; new technology that came mass produced. The lower price
                  turned out to have a high cost. Fifty years later, this
                  innovation leaves a legacy of microplastics polluting our
                  planet.
                  <br />
                  <br />
                  Better Flags is the sister company of Hemptex, the Dutch
                  manufacturer of regenerative hemp flags. Both companies are
                  united by a common cause: to pivot the flag industry toward
                  sustainability. Hemp flags represent the premium, regenerative
                  option, while CiCLO&reg;-enhanced Better Flags offer a
                  cost-efficient path towards the same goal &ndash; transforming
                  flags from long-lasting waste into materials that return
                  naturally to the environment.
                </p>
                <div className="btn_wrapper">
                  <Link href="/about" className="button w-inline-block">
                    <div className="btn_text">LEARN MORE</div>
                    <div className="embed_icon w-embed">
                      <ArrowIcon />
                    </div>
                    <div className="btn_overlay" />
                  </Link>
                </div>
              </div>
              <img src="/images/BF-CiCLO-Icon_12.svg" loading="lazy"
              decoding="async" alt="Better Flags | CiClO Flags" className="more_el" />
              <img
                src="/images/BF-CiCLO-Icon.png"
                loading="lazy"
              decoding="async"
                alt="Better Flags | CiClO Flags"
                className="more-el"
              />
            </div>
          </div>
        </section>

        {/* Solution to Microplastics */}
        <section className="section_solution">
          <div className="container-large">
            <div className="padding-global">
              <div className="header_wrapper is-solution">
                <div className="solution_left-header">
                  <img
                    src="/images/BF-CiCLO_2.svg"
                    loading="lazy"
              decoding="async"
                    alt="Better Flags | CiClO Flags"
                    style={{ width: "183px", height: "67px" }}
                  />
                  <h2 className="heading-style-h2">
                    Our Solution to{" "}
                    <span className="w_line">Microplastics</span>
                  </h2>
                </div>
                <div className="solution_right-header">
                  <p className="text-size-regular">
                    Microplastics harm ecosystems and show up in our bodies.
                    Currently the world is learning about the consequences:
                    inflammation, oxidative stress, DNA damage, and organ
                    dysfunction in animals and likely in humans as well. Polyester
                    flags, even when made from recycled PET, are part of this
                    problem, with over 150 million flags purchased in the US
                    alone.
                    <br />
                    <br />
                    Enhanced with CiCLO&reg;, Better Flags biodegrade in
                    approximately three years. This technology is revolutionary,
                    and validated by independent laboratories using recognized
                    methods, including ASTM D6691, D5988, D5511, and D5210. It
                    also holds the highly coveted OEKO-TEX&reg; ECO PASSPORT
                    certification.
                  </p>
                  <div className="btn_wrapper">
                    <Link href="/ready-to-buy" className="button w-inline-block">
                      <div className="btn_text">ORDER YOUR FLAG</div>
                      <div className="embed_icon w-embed">
                        <ArrowIcon />
                      </div>
                      <div className="btn_overlay" />
                    </Link>
                  </div>
                </div>
              </div>
              <div className="solution_cards">
                <div className="solution_card is-1">
                  <div>
                    <img
                      src="/images/BF-CiCLO_3.png"
                      loading="lazy"
              decoding="async"
                      alt="Waving flag"
                      className="solution_banner"
                    />
                  </div>
                  <div className="solution_details">
                    <div className="stats_top-details">
                      <div className="stats_text">
                        <span className="counter">90</span>%+
                      </div>
                    </div>
                    <p className="text-size-medium text-color-alternate">
                      <strong>min biodegradation</strong> reached by CiCLO&reg; fabrics.
                    </p>
                  </div>
                  <img src="/images/BF-CiCLO-Icon_16.svg" loading="lazy"
              decoding="async" alt="Better Flags" className="stat_ele-1" />
                </div>
                <div className="solution_card is-2">
                  <div>
                    <img
                      src="/images/BF-CiCLO_4.png"
                      loading="lazy"
              decoding="async"
                      alt="Underwater plastic debris"
                      className="solution_banner"
                    />
                  </div>
                  <div className="solution_details is-orange">
                    <div className="stats_top-details">
                      <div className="stats_text">
                        <span className="counter">35</span>%
                      </div>
                    </div>
                    <p className="text-size-medium text-color-alternate">
                      <strong>of ocean microplastics come from synthetic textiles</strong>
                    </p>
                  </div>
                </div>
                <div className="solution_card is-3">
                  <div>
                    <img
                      src="/images/BF-CiCLO_5.png"
                      loading="lazy"
              decoding="async"
                      alt="Discarded plastic bottle"
                      className="solution_banner"
                    />
                  </div>
                  <div className="solution_details is-red">
                    <div className="stats_top-details">
                      <div className="stats_text">
                        <span className="counter">50</span>+ billion
                      </div>
                    </div>
                    <p className="text-size-medium text-color-alternate">
                      plastic bottles = the yearly ocean microfiber load (weight equivalent).
                    </p>
                  </div>
                  <img src="/images/BF-CiCLO-Icon_17.svg" loading="lazy"
              decoding="async" alt="Better Flags" className="stat_ele-1" />
                </div>
              </div>
            </div>
          </div>
          <img src="/images/BF-CiCLO-Icon_11.svg" loading="lazy"
              decoding="async" alt="Better Flags" className="stats_ele" />
        </section>

        {/* CTA - 1% for the Planet */}
        <section className="section_cta">
          <div className="custom_container is-cta">
            <div className="custom_50 is-left">
              <div className="cta_banner">
                <img
                  src="/images/BF-CiCLO_25.png"
                  loading="lazy"
              decoding="async"
                  alt="1% for the Planet"
                  sizes="100vw"
                  srcSet="/images/BF-CiCLO_25-p-500.png 500w, /images/BF-CiCLO_25.png 520w"
                  className="cta_image"
                />
              </div>
            </div>
            <div className="custom_50 is-right is-red">
              <div className="cta_contents">
                <div className="cta_content-wrap">
                  <h2 className="heading-style-h2 text-color-alternate">
                    1% for the Planet. 100% for Positive Change.
                  </h2>
                  <p className="text-size-regular text-color-alternate">
                    As proud members of 1% for the Planet, we donate a portion of
                    every sale to environmental causes &mdash; ensuring our
                    commitment to sustainability goes beyond materials.
                  </p>
                  <div className="btn_wrapper">
                    <Link href="/custom-flags" className="button is-secondary is-white w-inline-block">
                      <div className="btn_text">explore custom flags</div>
                      <div className="embed_icon w-embed">
                        <ArrowIcon />
                      </div>
                      <div className="btn_overlay" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Marquee */}
        <section className="section_marquee is-yellow">
          <div className="marquee">
            <div className="marquee_mover stats">
              {["Built to Last", "Eco-Smart Choice", "Premium Craftsmanship", "Trusted Worldwide", "Built to Last", "Built to Last", "Eco-Smart Choice", "Premium Craftsmanship", "Trusted Worldwide", "Built to Last"].map((text, i) => (
                <div className="m_item" key={`a-${i}`}>
                  <div>{text}</div>
                  <Image
                    src={`/images/BF-CiCLO-Icon_${(i % 5) + 5}.svg`}
                    loading="lazy"
                    alt="Better Flags"
                    className="marquee_icon"
                    width={30}
                    height={30}
                  />
                </div>
              ))}
            </div>
            <div className="marquee_mover stats" aria-hidden="true">
              {["Built to Last", "Eco-Smart Choice", "Premium Craftsmanship", "Trusted Worldwide", "Built to Last", "Built to Last", "Eco-Smart Choice", "Premium Craftsmanship", "Trusted Worldwide", "Built to Last"].map((text, i) => (
                <div className="m_item" key={`b-${i}`}>
                  <div>{text}</div>
                  <Image
                    src={`/images/BF-CiCLO-Icon_${(i % 5) + 5}.svg`}
                    loading="lazy"
                    alt="Better Flags"
                    className="marquee_icon"
                    width={30}
                    height={30}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section className="section_faq">
          <div className="container-large">
            <div className="padding-global">
              <div className="header_wrapper is-faq">
                <h2 className="heading-style-h2">
                  Frequently Asked <span className="w_line">Questions</span>
                </h2>
              </div>
              <div className="faq_container">
                <div className="w-dyn-list">
                  <div role="list" className="faq_lists w-dyn-items">
                    <FaqItem
                      question="How do I care for my Better Flag?"
                      answer="Caring for your Better Flag is simple: rinse off dust or dirt with cold water, avoid machine drying, and bring the flag in during storms to extend its lifespan. And when the time comes to retire it, you won't be contributing to long-term pollution. Our biodegradable polyester enhanced with CiCLO® is engineered to break down in landfill conditions in approximately 3 years."
                    />
                    <FaqItem
                      question="How is a Better Flag printed?"
                      answer="Each Better Flag is printed using high-quality dye-sublimation inks. The design is infused into the fabric in a post-print heat process, which ensures vibrant colours, excellent image clarity, and durability for outdoor use."
                    />
                    <FaqItem
                      question="How durable is a Better Flag?"
                      answer="Better Flags deliver the same high-performance you'd expect from a conventional polyester flag. Typical lifespan under outdoor conditions can range from 2-5 years before significant wear appears."
                    />
                    <FaqItem
                      question="Do you make flags from natural materials?"
                      answer={`Our sister brand, <a href="https://www.hemptex.earth/">Hemptex</a>, creates regenerative hemp-based flags that leave nothing behind but better soil. The hemp is ethically sourced from smallholder farmers in Uttarakhand, India, supporting rural communities, restoring land, and offering a completely natural, microplastic-free alternative.`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features List */}
        <section className="section_lists">
          <div className="container-large">
            <div className="padding-global">
              <div className="block_container">
                <div className="lists_grid">
                  <div className="list_card">
                    <div className="embed_icon w-embed">
                      <svg xmlns="http://www.w3.org/2000/svg" width="35" height="35" viewBox="0 0 35 35" fill="none">
                        <path opacity="0.983" fillRule="evenodd" clipRule="evenodd" d="M13.4326 0.991211C18.7881 1.16043 22.6846 3.60998 25.1221 8.33984C28.8724 9.72036 31.5042 12.2611 33.0176 15.9619C34.5883 20.4408 34.0414 24.6336 31.377 28.54C28.3503 32.3938 24.3741 34.1597 19.4482 33.8379C14.8898 33.2523 11.4604 30.985 9.16016 27.0361C8.84905 26.414 8.57562 25.7759 8.33984 25.1221C3.68816 22.7436 1.23861 18.9269 0.991211 13.6719C1.22158 8.34265 3.7053 4.49175 8.44238 2.11914C10.0445 1.42784 11.708 1.05187 13.4326 0.991211Z" fill="white" />
                      </svg>
                    </div>
                    <h2 className="heading-20">Built to Last</h2>
                    <p className="body_text is-white">
                      From weaving in Germany to assembly in Austria and the Netherlands, every stage of Better Flags&apos; production is transparent and documented.
                    </p>
                  </div>
                  <div className="list_card">
                    <div className="embed_icon w-embed">
                      <svg xmlns="http://www.w3.org/2000/svg" width="35" height="35" viewBox="0 0 35 35" fill="none">
                        <path opacity="0.985" fillRule="evenodd" clipRule="evenodd" d="M3.58887 3.58887C7.19325 3.69242 10.4061 4.84314 13.2275 7.04102C15.8 9.3949 17.2128 12.323 17.4658 15.8252C18.0094 10.279 20.8805 6.53065 26.0791 4.58008C27.784 3.98452 29.5386 3.65412 31.3428 3.58887C31.2392 7.19318 30.0885 10.4061 27.8906 13.2275C25.5408 15.8093 22.6127 17.2106 19.1064 17.4316C15.9545 17.7609 12.9696 17.2141 10.1514 15.791C7.26407 14.0186 5.33863 11.5006 4.375 8.2373C3.91344 6.72117 3.65139 5.17169 3.58887 3.58887Z" fill="white" />
                        <path opacity="0.985" fillRule="evenodd" clipRule="evenodd" d="M3.58887 17.4658C7.32771 17.5457 10.6317 18.7649 13.501 21.123C15.8977 23.4679 17.2192 26.3276 17.4658 29.7021C17.9519 24.248 20.7318 20.5224 25.8057 18.5254C27.5928 17.8603 29.4385 17.5072 31.3428 17.4658C31.2208 21.1715 30.0018 24.4528 27.6855 27.3096C25.7234 29.3903 23.3194 30.6549 20.4736 31.1035C17.5446 31.5793 14.6735 31.3515 11.8604 30.4199C8.70181 29.1754 6.43452 26.9994 5.05859 23.8916C4.1635 21.8429 3.67359 19.701 3.58887 17.4658Z" fill="white" />
                      </svg>
                    </div>
                    <h2 className="heading-20">Sustainable and Traceable</h2>
                    <p className="body_text is-white">
                      All Better Flags are made from polyester enhanced with CiCLO&reg;, sourced responsibly and exclusively from European suppliers.
                    </p>
                  </div>
                  <div className="list_card">
                    <div className="embed_icon w-embed">
                      <svg xmlns="http://www.w3.org/2000/svg" width="35" height="35" viewBox="0 0 35 35" fill="none">
                        <path opacity="0.98" fillRule="evenodd" clipRule="evenodd" d="M16.646 1.74283C22.3794 1.65321 26.9481 3.88628 30.3521 8.44205C33.3691 13.0419 33.9616 17.9411 32.1294 23.1393C29.939 28.3659 26.0767 31.613 20.5425 32.8805C14.8612 33.8121 9.99638 32.2513 5.94779 28.1979C2.44689 24.2329 1.14806 19.6299 2.05131 14.3893C3.56485 8.02225 7.47275 3.95486 13.7749 2.18716C14.7316 1.97103 15.6887 1.82291 16.646 1.74283Z" fill="white" />
                      </svg>
                    </div>
                    <h2 className="heading-20">Planet Friendly</h2>
                    <p className="body_text is-white">
                      Designed for a lifetime of use, Better Flags biodegrade naturally within approximately three years once discarded.
                    </p>
                  </div>
                  <div className="list_card">
                    <div className="embed_icon w-embed">
                      <svg xmlns="http://www.w3.org/2000/svg" width="35" height="35" viewBox="0 0 35 35" fill="none">
                        <path opacity="0.98" fillRule="evenodd" clipRule="evenodd" d="M-0.0341797 14.9368C-0.0341797 13.957 -0.0341797 12.9772 -0.0341797 11.9974C0.133496 11.6162 0.42972 11.3998 0.854492 11.348C1.53809 11.3024 2.22168 11.3024 2.90527 11.348C3.95291 11.388 4.87576 11.7412 5.67383 12.4075C5.84126 11.8742 5.96659 11.3273 6.0498 10.7669C3.70506 10.3704 2.32648 9.00324 1.91406 6.66535C1.92319 5.39758 2.15106 4.16711 2.59766 2.97395C2.82566 2.69272 3.12188 2.55601 3.48633 2.56379C4.37544 2.73195 5.25272 2.94842 6.11816 3.21321C8.21249 4.26834 9.11258 5.96593 8.81836 8.30598C8.23464 10.6322 7.75612 12.9792 7.38281 15.347C7.1843 19.0633 8.65402 21.9002 11.792 23.8577C13.1283 24.4689 14.4728 25.0614 15.8252 25.6351C16.1271 25.8514 16.2866 26.1476 16.3037 26.5238C16.224 27.5832 16.0303 28.6199 15.7227 29.6341C14.8925 31.4077 13.4911 32.3192 11.5186 32.3685C10.6462 32.3221 9.78024 32.2195 8.9209 32.0609C8.69976 31.9679 8.52886 31.8198 8.4082 31.6165C8.28119 30.3854 8.41791 29.1777 8.81836 27.9935C9.22831 27.0139 9.90056 26.2734 10.835 25.7718C10.4187 25.5353 10.0199 25.2732 9.63867 24.9857C8.82752 25.602 7.92743 26.0463 6.93848 26.3187C5.18381 26.6074 3.71409 26.0947 2.5293 24.7806C2.04662 24.0926 1.5909 23.3862 1.16211 22.6614C0.953169 22.1036 1.07849 21.6364 1.53809 21.2601C2.18766 20.8555 2.84847 20.4681 3.52051 20.098C4.2392 19.7869 4.99116 19.6274 5.77637 19.6195C5.67885 19.3382 5.5877 19.0534 5.50293 18.765C3.505 18.9672 1.89855 18.2836 0.683594 16.7142C0.345929 16.154 0.106671 15.5616 -0.0341797 14.9368Z" fill="white" />
                        <path opacity="0.98" fillRule="evenodd" clipRule="evenodd" d="M34.9658 11.9966C34.9658 12.9764 34.9658 13.9563 34.9658 14.9361C34.4768 16.9403 33.2236 18.1822 31.2061 18.6616C30.6123 18.6731 30.0199 18.7073 29.4287 18.7642C29.332 19.0314 29.2636 19.3048 29.2236 19.5845C30.1727 19.554 31.0613 19.7705 31.8896 20.2339C32.535 20.6287 33.1615 21.0503 33.7695 21.4986C33.9169 21.7557 33.9625 22.0292 33.9062 22.3189C33.5146 23.1708 33.0361 23.9684 32.4707 24.7114C30.9824 26.2769 29.2165 26.6985 27.1729 25.9761C26.5513 25.6502 25.9474 25.297 25.3613 24.9165C24.9693 25.2437 24.5478 25.5285 24.0967 25.771C25.1779 26.3489 25.8956 27.2262 26.25 28.4029C26.5158 29.4124 26.6297 30.4378 26.5918 31.479C26.4988 31.7002 26.3507 31.8711 26.1475 31.9917C25.0262 32.2743 23.887 32.3882 22.7295 32.3335C20.5149 31.8962 19.2274 30.5631 18.8672 28.3345C18.7846 27.731 18.7049 27.1272 18.6279 26.523C18.6439 26.1493 18.8033 25.8531 19.1064 25.6343C20.4589 25.0606 21.8033 24.4682 23.1396 23.857C26.2776 21.8994 27.7473 19.0625 27.5488 15.3462C27.1843 12.9992 26.7058 10.675 26.1133 8.37356C25.7984 6.00654 26.6985 4.28616 28.8135 3.21242C29.6792 2.94756 30.5565 2.73109 31.4453 2.56301C31.8784 2.55153 32.1974 2.73382 32.4023 3.10989C32.6397 3.94526 32.8448 4.78837 33.0176 5.63918C33.141 7.84302 32.2181 9.4267 30.249 10.3902C29.804 10.5583 29.3483 10.6837 28.8818 10.7661C28.965 11.3265 29.0904 11.8734 29.2578 12.4068C30.0926 11.703 31.061 11.3498 32.1631 11.3472C32.8011 11.3016 33.4392 11.3016 34.0771 11.3472C34.4775 11.4323 34.7738 11.6488 34.9658 11.9966Z" fill="white" />
                        <path opacity="0.981" fillRule="evenodd" clipRule="evenodd" d="M17.3293 7.07513C17.7445 7.06057 18.0749 7.22005 18.3205 7.55365C18.8578 8.77612 19.4388 9.97241 20.0637 11.1425C21.3299 11.3745 22.6059 11.5567 23.8918 11.6894C24.4457 11.7649 24.742 12.0839 24.7805 12.6464C24.7392 12.8231 24.6823 12.994 24.6096 13.1591C23.6053 14.0951 22.6255 15.0521 21.6702 16.0302C21.6246 16.1897 21.6246 16.3492 21.6702 16.5087C21.9043 17.6795 22.1208 18.853 22.3196 20.0292C22.3425 20.5311 22.1146 20.85 21.636 20.9863C21.4016 21.0342 21.1737 21.0114 20.9524 20.9179C19.817 20.2647 18.6662 19.6381 17.5002 19.038C16.3245 19.6544 15.1511 20.2811 13.9797 20.9179C13.2106 21.1371 12.7549 20.8523 12.6125 20.0634C12.901 18.7238 13.1403 17.3794 13.3303 16.0302C12.4183 15.0726 11.4612 14.1612 10.4592 13.2958C10.0746 12.6836 10.1771 12.1709 10.7668 11.7577C12.165 11.5916 13.555 11.3865 14.9368 11.1425C15.5483 9.90801 16.1521 8.66613 16.7483 7.41693C16.9213 7.25266 17.115 7.13871 17.3293 7.07513Z" fill="white" />
                      </svg>
                    </div>
                    <h2 className="heading-20">Awarded &amp; Certified</h2>
                    <p className="body_text is-white">
                      Better Flags materials meet global standards for environmental responsibility, and carry OEKO-TEX&reg; ECO PASSPORT certification.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <Footer />
      </main>
    </div>
  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  return (
    <div role="listitem" className="w-dyn-item">
      <div className="faq w-dropdown">
        <div className="faq_toggle w-dropdown-toggle">
          <div>{question}</div>
          <div className="faq_arrow">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              loading="lazy"
              decoding="async"
              alt=""
              src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/69076ac506c5bc0db3dc02c3_ic_baseline-plus.svg"
              className="faq_plus"
              style={{ opacity: 1 }}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              loading="lazy"
              decoding="async"
              alt=""
              src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/69076aaa65c1a1b4f9bb25df_ic_baseline-minus.svg"
              className="faq_minus"
              style={{ opacity: 0 }}
            />
          </div>
        </div>
        <nav className="faq_contents w-dropdown-list" style={{ height: 0 }}>
          <div className="faq_contents-wrapper">
            <div
              className="faq_rt w-richtext"
              dangerouslySetInnerHTML={{ __html: `<p>${answer}</p>` }}
            />
          </div>
        </nav>
      </div>
    </div>
  );
}
