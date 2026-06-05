import Image from "next/image";
import Link from "next/link";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ArrowIcon from "@/components/ArrowIcon";

// Builds a spiky "seal/starburst" outline: alternating outer/inner radii
// around the center produce the zigzag edge. Deterministic — computed once.
function starburstPath(
  spikes: number,
  outerR: number,
  innerR: number,
  cx = 100,
  cy = 100,
) {
  const step = Math.PI / spikes;
  let d = "";
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    const x = (cx + r * Math.cos(angle)).toFixed(2);
    const y = (cy + r * Math.sin(angle)).toFixed(2);
    d += `${i === 0 ? "M" : "L"}${x},${y}`;
  }
  return d + "Z";
}

const SCROLL_BURST = starburstPath(28, 100, 88);
// Slightly smaller starburst for the orange disc, so its zigzag edge sits
// inside the yellow one and the gold shows through between the teeth.
const SCROLL_BURST_INNER = starburstPath(28, 84, 74);

export default function About() {
  return (
    <div className="page-wrapper">
      <div className="global-styles w-embed" />
      <Navigation />
      <main className="main-wrapper">
        {/* Hero Section */}
        <section className="section_hero-component inside">
          <div className="container-large">
            <div className="padding-global inside">
              <div className="header_container inside">
                <div className="header_left half">
                  <div className="header_top">
                    <div className="overline">about us</div>
                  </div>
                  <div className="header_bottom">
                    <h1 className="heading-style-h1 sm">
                      Flags built with next-generation fabric{" "}
                      <span className="hero_w-line">technology</span>
                    </h1>
                    <p className="text-size-regular text-color-alternate">
                      Wave goodbye to microplastics pollution. Better Flags are
                      leading the shift with biodegradable polyester flags.
                    </p>
                  </div>
                </div>
                <div className="header_right is-hero">
                  <div className="hero_component-banner">
                    <img
                      className="hero_img-banner"
                      src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bda6a2af5d359fe903291_banner.png"
                      alt="Better Flags | CiClO Flags | Person running with a rainbow pride flag on a city street."
                      sizes="(max-width: 720px) 100vw, 720px"
                      loading="lazy"
                      srcSet="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bda6a2af5d359fe903291_banner-p-500.png 500w, https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bda6a2af5d359fe903291_banner.png 720w"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <a href="#about" className="scroll_more w-inline-block" aria-label="Scroll for more">
            <svg
              className="scroll_burst-badge"
              width={130}
              height={130}
              viewBox="0 0 200 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Spiky seal + inner disc spin together; text stays put (tilted). */}
              <g className="scroll_burst">
                <path d={SCROLL_BURST} fill="#FFC831" />
                <path d={SCROLL_BURST_INNER} fill="#F04E2D" />
              </g>
              <g transform="rotate(-20 100 100)">
                <text
                  x="100"
                  y="94"
                  textAnchor="middle"
                  fontSize="20"
                  fontWeight="400"
                  fontStyle="italic"
                  fill="#FFFFFF"
                >
                  SCROLL
                </text>
                <text
                  x="100"
                  y="120"
                  textAnchor="middle"
                  fontSize="20"
                  fontWeight="400"
                  fontStyle="italic"
                  fill="#FFFFFF"
                >
                  MORE
                </text>
              </g>
            </svg>
          </a>
        </section>

        {/* Marquee Section */}
        <section className="section_marquee is-yellow">
          <div className="marquee">
            <div className="marquee_mover stats">
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_5.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Eco-Smart Choice</div>
                <Image src="/images/BF-CiCLO-Icon_6.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Premium Craftsmanship</div>
                <Image src="/images/BF-CiCLO-Icon_7.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Trusted Worldwide</div>
                <Image src="/images/BF-CiCLO-Icon_8.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_9.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_5.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Eco-Smart Choice</div>
                <Image src="/images/BF-CiCLO-Icon_6.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Premium Craftsmanship</div>
                <Image src="/images/BF-CiCLO-Icon_7.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Trusted Worldwide</div>
                <Image src="/images/BF-CiCLO-Icon_8.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_9.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
            </div>
            <div className="marquee_mover">
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_5.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Eco-Smart Choice</div>
                <Image src="/images/BF-CiCLO-Icon_6.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Premium Craftsmanship</div>
                <Image src="/images/BF-CiCLO-Icon_7.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Trusted Worldwide</div>
                <Image src="/images/BF-CiCLO-Icon_8.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_9.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_5.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Eco-Smart Choice</div>
                <Image src="/images/BF-CiCLO-Icon_6.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Premium Craftsmanship</div>
                <Image src="/images/BF-CiCLO-Icon_7.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Trusted Worldwide</div>
                <Image src="/images/BF-CiCLO-Icon_8.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
              <div className="m_item">
                <div>Built to Last</div>
                <Image src="/images/BF-CiCLO-Icon_9.svg" loading="lazy" alt="Better Flags | CiClO Flags" className="marquee_icon" width={24} height={24} />
              </div>
            </div>
          </div>
        </section>

        {/* About / A New Standard Section */}
        <section id="about" className="section_shop">
          <div className="custom_container is-hero">
            <div className="custom_50 is-left bg-orange">
              <div className="cta_banner">
                <img
                  src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bdc0f7c20d2050a5a6627_Placeholder%20Image.png"
                  loading="lazy"
                  sizes="(max-width: 520px) 100vw, 520px"
                  srcSet="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bdc0f7c20d2050a5a6627_Placeholder%20Image-p-500.png 500w, https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bdc0f7c20d2050a5a6627_Placeholder%20Image.png 520w"
                  alt="Better Flags | CiCLO Flags | Dutch flag hanging in low light."
                  className="img_cover"
                />
              </div>
            </div>
            <div className="custom_50 is-right bg-gray">
              <div className="shop_contents is-gray">
                <div className="shop_top-contents">
                  <div className="top_block-bg is-white"></div>
                  <h2 className="heading-style-h2 is-shop">
                    A new standard for the flag industry
                  </h2>
                </div>
                <div className="shop_bottom-contents">
                  <p className="text-size-regular">
                    Better Flags was created by Niek van der Kuijl out of a
                    clear vision to make the flag industry more sustainable.
                    When Niek noticed that even the most inspiring movements
                    were using symbols made from plastic, he founded Hemptex to
                    produce regenerative, premium natural flags crafted from
                    hemp.
                    <br />
                    <br />
                    Having realized a premium proposition, Niek turned to the
                    challenge of mass-produced polluting polyester flags.
                    Recycled PET, the current &apos;sustainable option&apos;, is
                    not biodegradable, and the supply chain of PET is
                    notoriously untransparent. Niek founded Better Flags,
                    enhanced with CiCLO&reg; technology that allowed polyester
                    flags to naturally biodegrade over time. A polyester flag
                    that leaves no trace.
                    <br />
                    <br />
                    Together, Hemptex and Better Flags tackle the
                    industry&apos;s environmental challenges from every angle:
                    Hemptex delivers the ultimate natural and regenerative
                    product, while Better Flags provide a practical,
                    sustainable, and groundbreaking alternative for polyester
                    flags.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tech That Mimics Nature Section */}
        <section className="section">
          <div className="container-large">
            <div className="padding-global">
              <div className="block_header-wrapper is-natrure">
                <h2 className="heading-style-h2">
                  Tech that mimics{" "}
                  <span className="hero_w-line">nature</span>
                </h2>
                <p className="text-size-regular">
                  CiCLO&reg; works through a cutting edge, nature-mimicking
                  process. When blended into polyester and spun into fiber,
                  CiCLO&reg; forms small, microbe-accessible areas throughout
                  the strand. These sites attract naturally occurring microbes,
                  allowing them to enzymatically break down the polymer,
                  mineralizing it into CO&#8322;, water, and biomass. The
                  additive is permanent; it doesn&apos;t wash out and only
                  activates when the fibers are released into the environment.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Stats Section */}
        <section className="section_shop">
          <div className="custom_container">
            <div className="custom_50 is-left bg-gray">
              <div className="cta_banner">
                <img
                  src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bdc0f7c20d2050a5a6627_Placeholder%20Image.png"
                  loading="lazy"
                  sizes="(max-width: 520px) 100vw, 520px"
                  srcSet="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bdc0f7c20d2050a5a6627_Placeholder%20Image-p-500.png 500w, https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691bdc0f7c20d2050a5a6627_Placeholder%20Image.png 520w"
                  alt="Better Flags | CiCLO Flags | Dutch flag hanging in low light."
                  className="img_cover"
                />
              </div>
            </div>
            <div className="custom_50 is-right">
              <div className="stats_contents">
                <div className="stats_lists">
                  <div className="stats_list">
                    <div className="stats_count">
                      <span className="counter">94</span>%
                    </div>
                    <div className="stats_details-wrapper">
                      <p className="text-size-regular is-16px">
                        biodegradation in <strong>natural seawater</strong>{" "}
                        after ~<strong>1,362 days</strong> (ASTM D6691)
                      </p>
                    </div>
                  </div>
                  <div className="stats_list">
                    <div className="stats_count">
                      <span className="counter">91</span>%
                    </div>
                    <div className="stats_details-wrapper">
                      <p className="text-size-regular is-16px">
                        in <strong>soil</strong> after ~
                        <strong>1,171 days</strong> (ASTM D5988)
                      </p>
                    </div>
                  </div>
                  <div className="stats_list">
                    <div className="stats_count">
                      <span className="counter">91</span>%
                    </div>
                    <div className="stats_details-wrapper">
                      <p className="text-size-regular is-16px">
                        in <strong>anaerobic landfill</strong> conditions after
                        ~<strong>1,278 days</strong> (ASTM D5511)
                      </p>
                    </div>
                  </div>
                  <div className="stats_list">
                    <div className="stats_count">
                      <span className="counter">90</span>%
                    </div>
                    <div className="stats_details-wrapper">
                      <p className="text-size-regular is-16px">
                        in <strong>wastewater-sludge</strong> tests after ~
                        <strong>952 days</strong> (ASTM D5210)
                      </p>
                    </div>
                  </div>
                  <div className="btn_group is-hero is-buy">
                    <div className="btn_wrapper">
                      <Link
                        href="/resources"
                        className="button w-inline-block"
                      >
                        <div className="btn_text">
                          explore research and studies
                        </div>
                        <div className="embed_icon w-embed">
                          <ArrowIcon />
                        </div>
                        <div className="btn_overlay"></div>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* No Greenwashing Section */}
        <section className="section no-padding-button">
          <div className="container-large">
            <div className="padding-global">
              <div className="header_wrapper">
                <h2 className="heading-style-h2">No greenwashing here</h2>
              </div>
              <div className="green_lists">
                <div className="green_card first">
                  <div className="img_thumbnail-wrapper">
                    <img
                      src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691c8d14d0bca7d16e293f3a_Transparency.png"
                      loading="lazy"
                      alt="Better Flags | CiClO Flags | Close-up of a green leaf showing detailed veins and water droplets on its surface."
                      className="img_thumbnail"
                    />
                  </div>
                  <div className="green_details">
                    <h3 className="heading-style-h3">Transparency</h3>
                    <p className="text-size-medium">
                      From the U.S. technology that powers CiCLO&reg;, woven in
                      Germany by Georg+Otto Friedrich, assembled by
                      FAHNENG&Auml;RTNER, and printing in Europe with some of
                      the most cutting-edge systems &ndash; every step in our
                      supply chain is fully traceable.
                    </p>
                  </div>
                </div>
                <div className="green_card">
                  <div className="img_thumbnail-wrapper">
                    <img
                      src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691c8e0db48eb0bda170307c_Integrity.png"
                      loading="lazy"
                      alt="Better Flags | CiClO Flags | Pile of assorted empty plastic bottles and containers in various colors."
                      className="img_thumbnail"
                    />
                  </div>
                  <div className="green_details">
                    <h3 className="heading-style-h3">Integrity</h3>
                    <p className="text-size-medium">
                      No greenwashing. Instead: accountability and the best
                      existing solution to one of the flag industry&apos;s
                      biggest environmental challenges.
                    </p>
                  </div>
                </div>
                <div className="green_card">
                  <div className="img_thumbnail-wrapper">
                    <img
                      src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691c8e22edb2819ae7929dd2_Honesty.png"
                      loading="lazy"
                      alt="Better Flags | CiClO Flags | Close-up of red and white striped fabric with black seams."
                      className="img_thumbnail"
                    />
                  </div>
                  <div className="green_details">
                    <h3 className="heading-style-h3">Honesty</h3>
                    <p className="text-size-medium">
                      Better Flags are designed to biodegrade over time and are
                      made with recycled and traceable PET. This means true
                      impact. But lets also be real: all polyester, even when
                      CiCLO enhanced, remains petroleum-based, made out of a
                      non-renewable resource.
                    </p>
                  </div>
                </div>
                <div className="green_card last">
                  <div className="img_thumbnail-wrapper">
                    <img
                      src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691c8e3c1a89b73676a2342e_Impact.png"
                      loading="lazy"
                      alt="Better Flags | CiClO Flags | Person with a mustard sweater holding a large Canadian flag against a cloudy sky."
                      className="img_thumbnail"
                    />
                  </div>
                  <div className="green_details">
                    <h3 className="heading-style-h3">Impact</h3>
                    <p className="text-size-medium">
                      With over 150 million flags sold each year in the U.S
                      alone, the industry&apos;s footprint is massive. A single
                      polyester flag can shed up to 25.5% of its weight as
                      microplastics. Better Flags provide a responsible
                      alternative, reducing waste and setting a new benchmark
                      for sustainable branding.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Section - Backing the Claim */}
        <section className="section_cta">
          <div className="custom_container is-cta">
            <div className="custom_50 is-left">
              <div className="cta_banner">
                <img
                  src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691c8e9aad24d253eaf74581_flag.png"
                  loading="lazy"
                  alt="Better Flags | CiCLO Flags | Person with brown hair and a mustard sweater holding a large Canadian flag against a cloudy sky."
                  sizes="100vw"
                  srcSet="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691c8e9aad24d253eaf74581_flag-p-500.png 500w, https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/691c8e9aad24d253eaf74581_flag.png 520w"
                  className="cta_image"
                />
              </div>
            </div>
            <div className="custom_50 is-right is-red">
              <div className="cta_contents">
                <div className="cta_content-wrap">
                  <h2 className="heading-style-h2 text-color-alternate">
                    Backing the claim
                  </h2>
                  <p className="text-size-regular text-color-alternate">
                    Better Flags takes a systematic, audited, and evolving
                    approach to impact, covering certified CiCLO&reg; supply
                    partners, third-party testing, and only European-based
                    manufacturing.
                  </p>
                  <div className="btn_wrapper">
                    <Link
                      href="/custom-flags"
                      className="button is-secondary is-white w-inline-block"
                    >
                      <div className="btn_text">Shop Custom Flags</div>
                      <div className="embed_icon w-embed">
                        <ArrowIcon />
                      </div>
                      <div className="btn_overlay"></div>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Lists / Features Section */}
        <section className="section_lists">
          <div className="container-large">
            <div className="padding-global">
              <div className="block_container">
                <div className="lists_grid">
                  <div className="list_card">
                    <div className="embed_icon w-embed">
                      <svg xmlns="http://www.w3.org/2000/svg" width="35" height="35" viewBox="0 0 35 35" fill="none">
                        <path opacity="0.983" fillRule="evenodd" clipRule="evenodd" d="M13.4326 0.991211C18.7881 1.16043 22.6846 3.60998 25.1221 8.33984C28.8724 9.72036 31.5042 12.2611 33.0176 15.9619C34.5883 20.4408 34.0414 24.6336 31.377 28.54C28.3503 32.3938 24.3741 34.1597 19.4482 33.8379C14.8898 33.2523 11.4604 30.985 9.16016 27.0361C8.84905 26.414 8.57562 25.7759 8.33984 25.1221C3.68816 22.7436 1.23861 18.9269 0.991211 13.6719C1.22158 8.34265 3.7053 4.49175 8.44238 2.11914C10.0445 1.42784 11.708 1.05187 13.4326 0.991211ZM20.6787 7.62207C22.1523 7.6503 23.5878 7.90098 24.9854 8.37402C25.4151 9.21888 25.6999 10.1075 25.8398 11.04C23.2529 9.72569 20.5527 9.44084 17.7393 10.1855C13.21 11.6846 10.5782 14.795 9.84375 19.5166C9.60217 21.7494 10.001 23.8571 11.04 25.8398C10.1091 25.7005 9.22045 25.4157 8.37402 24.9854C6.90683 20.2056 7.76132 15.899 10.9375 12.0654C13.562 9.22086 16.809 7.73972 20.6787 7.62207ZM26.0107 11.2451C28.619 12.7273 30.3622 14.9148 31.2402 17.8076C32.28 22.321 31.0838 26.115 27.6514 29.1895C24.2138 31.7866 20.4768 32.3107 16.4404 30.7617C14.2092 29.7497 12.4774 28.1887 11.2451 26.0791C15.7363 26.7505 19.5986 25.4973 22.832 22.3193C25.6689 19.1508 26.7284 15.4594 26.0107 11.2451Z" fill="white" />
                      </svg>
                    </div>
                    <h2 className="heading-20">Built to Last</h2>
                    <p className="body_text is-white">
                      From weaving in Germany to assembly in Austria and the
                      Netherlands, every stage of Better Flags&apos; production
                      is transparent and documented.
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
                      All Better Flags are made from polyester enhanced with
                      CiCLO&reg;, sourced responsibly and exclusively from
                      European suppliers.
                    </p>
                  </div>
                  <div className="list_card">
                    <div className="embed_icon w-embed">
                      <svg xmlns="http://www.w3.org/2000/svg" width="35" height="35" viewBox="0 0 35 35" fill="none">
                        <path opacity="0.98" fillRule="evenodd" clipRule="evenodd" d="M16.646 1.74283C22.3794 1.65321 26.9481 3.88628 30.3521 8.44205C33.3691 13.0419 33.9616 17.9411 32.1294 23.1393C29.939 28.3659 26.0767 31.613 20.5425 32.8805C14.8612 33.8121 9.99638 32.2513 5.94779 28.1979C2.44689 24.2329 1.14806 19.6299 2.05131 14.3893C3.56485 8.02225 7.47275 3.95486 13.7749 2.18716C14.7316 1.97103 15.6887 1.82291 16.646 1.74283ZM20.3374 4.34048C22.6505 4.87599 24.69 5.92417 26.4556 7.48502C27.2975 9.35041 27.2292 11.1733 26.2505 12.9538C25.7054 14.4043 25.8421 15.7943 26.6607 17.1237C27.1477 18.0648 27.7743 18.8965 28.5406 19.6188C28.8665 19.832 29.2083 19.8775 29.566 19.7555C29.9278 19.3821 30.3379 19.0745 30.7964 18.8327C30.1897 23.6681 27.7288 27.2342 23.4136 29.5309C22.714 29.8637 21.9962 30.1485 21.2603 30.3854C21.3392 29.9524 21.4988 29.5423 21.7388 29.1549C21.9439 28.8587 22.149 28.5625 22.354 28.2663C23.1495 27.4023 23.9699 26.5593 24.815 25.737C25.8971 24.2668 25.5895 23.1844 23.8921 22.4899C23.2272 22.2521 22.5436 22.0926 21.8413 22.0114C21.4395 21.9071 21.1091 21.6906 20.8501 21.362C20.4913 20.5579 20.0812 19.7831 19.6197 19.0377C18.9819 18.2062 18.1388 17.7732 17.0904 17.7389C15.968 17.914 14.8401 17.9709 13.7066 17.9098C13.0257 17.8266 12.513 17.4961 12.1685 16.9186C12.0152 16.3071 11.8784 15.6918 11.7583 15.0729C11.5514 14.6594 11.278 14.2948 10.938 13.9792C10.4391 12.9333 10.7468 12.2725 11.8609 11.9967C12.1481 12.0279 12.4216 12.1077 12.6812 12.236C13.285 12.6062 13.923 12.9025 14.5953 13.1247C15.5383 13.185 16.0738 12.7407 16.2017 11.7917C16.2701 10.6979 16.3384 9.60416 16.4068 8.51041C16.5384 7.59706 16.9599 6.85652 17.6714 6.28873C18.1612 6.03437 18.6625 5.80651 19.1753 5.60513C19.695 5.30207 20.0823 4.88053 20.3374 4.34048ZM4.68314 13.2272C5.20644 16.2908 6.84706 18.5353 9.60502 19.9606C10.3047 20.2589 10.9542 20.6349 11.5533 21.0885C11.6346 21.3538 11.6802 21.6273 11.69 21.9088C11.7611 22.7755 11.7726 23.6414 11.7242 24.5065C11.7472 25.4981 12.2029 26.2159 13.0913 26.6598C14.0219 27.0504 14.8535 27.586 15.5865 28.2663C16.0368 29.0708 16.2305 29.9366 16.1675 30.8639C10.8111 30.1206 7.06273 27.2724 4.9224 22.319C3.79032 19.3154 3.71057 16.2848 4.68314 13.2272Z" fill="white" />
                      </svg>
                    </div>
                    <h2 className="heading-20">Planet Friendly</h2>
                    <p className="body_text is-white">
                      Designed for a lifetime of use, Better Flags biodegrade
                      naturally within approximately three years once discarded.
                    </p>
                  </div>
                  <div className="list_card">
                    <div className="embed_icon w-embed">
                      <svg xmlns="http://www.w3.org/2000/svg" width="35" height="35" viewBox="0 0 35 35" fill="none">
                        <g clipPath="url(#clip0_8967_398)">
                          <path opacity="0.98" fillRule="evenodd" clipRule="evenodd" d="M-0.0341797 14.9368C-0.0341797 13.957 -0.0341797 12.9772 -0.0341797 11.9974C0.133496 11.6162 0.42972 11.3998 0.854492 11.348C1.53809 11.3024 2.22168 11.3024 2.90527 11.348C3.95291 11.388 4.87576 11.7412 5.67383 12.4075C5.84126 11.8742 5.96659 11.3273 6.0498 10.7669C3.70506 10.3704 2.32648 9.00324 1.91406 6.66535C1.92319 5.39758 2.15106 4.16711 2.59766 2.97395C2.82566 2.69272 3.12188 2.55601 3.48633 2.56379C4.37544 2.73195 5.25272 2.94842 6.11816 3.21321C8.21249 4.26834 9.11258 5.96593 8.81836 8.30598C8.23464 10.6322 7.75612 12.9792 7.38281 15.347C7.1843 19.0633 8.65402 21.9002 11.792 23.8577C13.1283 24.4689 14.4728 25.0614 15.8252 25.6351C16.1271 25.8514 16.2866 26.1476 16.3037 26.5238C16.224 27.5832 16.0303 28.6199 15.7227 29.6341C14.8925 31.4077 13.4911 32.3192 11.5186 32.3685C10.6462 32.3221 9.78024 32.2195 8.9209 32.0609C8.69976 31.9679 8.52886 31.8198 8.4082 31.6165C8.28119 30.3854 8.41791 29.1777 8.81836 27.9935C9.22831 27.0139 9.90056 26.2734 10.835 25.7718C10.4187 25.5353 10.0199 25.2732 9.63867 24.9857C8.82752 25.602 7.92743 26.0463 6.93848 26.3187C5.18381 26.6074 3.71409 26.0947 2.5293 24.7806C2.04662 24.0926 1.5909 23.3862 1.16211 22.6614C0.953169 22.1036 1.07849 21.6364 1.53809 21.2601C2.18766 20.8555 2.84847 20.4681 3.52051 20.098C4.2392 19.7869 4.99116 19.6274 5.77637 19.6195C5.67885 19.3382 5.5877 19.0534 5.50293 18.765C3.505 18.9672 1.89855 18.2836 0.683594 16.7142C0.345929 16.154 0.106671 15.5616 -0.0341797 14.9368Z" fill="white" />
                          <path opacity="0.98" fillRule="evenodd" clipRule="evenodd" d="M34.9658 11.9966C34.9658 12.9764 34.9658 13.9563 34.9658 14.9361C34.4768 16.9403 33.2236 18.1822 31.2061 18.6616C30.6123 18.6731 30.0199 18.7073 29.4287 18.7642C29.332 19.0314 29.2636 19.3048 29.2236 19.5845C30.1727 19.554 31.0613 19.7705 31.8896 20.2339C32.535 20.6287 33.1615 21.0503 33.7695 21.4986C33.9169 21.7557 33.9625 22.0292 33.9062 22.3189C33.5146 23.1708 33.0361 23.9684 32.4707 24.7114C30.9824 26.2769 29.2165 26.6985 27.1729 25.9761C26.5513 25.6502 25.9474 25.297 25.3613 24.9165C24.9693 25.2437 24.5478 25.5285 24.0967 25.771C25.1779 26.3489 25.8956 27.2262 26.25 28.4029C26.5158 29.4124 26.6297 30.4378 26.5918 31.479C26.4988 31.7002 26.3507 31.8711 26.1475 31.9917C25.0262 32.2743 23.887 32.3882 22.7295 32.3335C20.5149 31.8962 19.2274 30.5631 18.8672 28.3345C18.7846 27.731 18.7049 27.1272 18.6279 26.523C18.6439 26.1493 18.8033 25.8531 19.1064 25.6343C20.4589 25.0606 21.8033 24.4682 23.1396 23.857C26.2776 21.8994 27.7473 19.0625 27.5488 15.3462C27.1843 12.9992 26.7058 10.675 26.1133 8.37356C25.7984 6.00654 26.6985 4.28616 28.8135 3.21242C29.6792 2.94756 30.5565 2.73109 31.4453 2.56301C31.8784 2.55153 32.1974 2.73382 32.4023 3.10989C32.6397 3.94526 32.8448 4.78837 33.0176 5.63918C33.141 7.84302 32.2181 9.4267 30.249 10.3902C29.804 10.5583 29.3483 10.6837 28.8818 10.7661C28.965 11.3265 29.0904 11.8734 29.2578 12.4068C30.0926 11.703 31.061 11.3498 32.1631 11.3472C32.8011 11.3016 33.4392 11.3016 34.0771 11.3472C34.4775 11.4323 34.7738 11.6488 34.9658 11.9966Z" fill="white" />
                          <path opacity="0.981" fillRule="evenodd" clipRule="evenodd" d="M17.3293 7.07513C17.7445 7.06057 18.0749 7.22005 18.3205 7.55365C18.8578 8.77612 19.4388 9.97241 20.0637 11.1425C21.3299 11.3745 22.6059 11.5567 23.8918 11.6894C24.4457 11.7649 24.742 12.0839 24.7805 12.6464C24.7392 12.8231 24.6823 12.994 24.6096 13.1591C23.6053 14.0951 22.6255 15.0521 21.6702 16.0302C21.6246 16.1897 21.6246 16.3492 21.6702 16.5087C21.9043 17.6795 22.1208 18.853 22.3196 20.0292C22.3425 20.5311 22.1146 20.85 21.636 20.9863C21.4016 21.0342 21.1737 21.0114 20.9524 20.9179C19.817 20.2647 18.6662 19.6381 17.5002 19.038C16.3245 19.6544 15.1511 20.2811 13.9797 20.9179C13.2106 21.1371 12.7549 20.8523 12.6125 20.0634C12.901 18.7238 13.1403 17.3794 13.3303 16.0302C12.4183 15.0726 11.4612 14.1612 10.4592 13.2958C10.0746 12.6836 10.1771 12.1709 10.7668 11.7577C12.165 11.5916 13.555 11.3865 14.9368 11.1425C15.5483 9.90801 16.1521 8.66613 16.7483 7.41693C16.9213 7.25266 17.115 7.13871 17.3293 7.07513Z" fill="white" />
                        </g>
                        <defs>
                          <clipPath id="clip0_8967_398">
                            <rect width="35" height="35" fill="white" />
                          </clipPath>
                        </defs>
                      </svg>
                    </div>
                    <h2 className="heading-20">Awarded &amp; Certified</h2>
                    <p className="body_text is-white">
                      Better Flags materials meet global standards for
                      environmental responsibility, and carry OEKO-TEX&reg; ECO
                      PASSPORT certification.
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
