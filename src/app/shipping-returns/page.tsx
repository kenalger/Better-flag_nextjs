import Image from "next/image";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";

export default function ShippingReturns() {
  return (
    <div className="page-wrapper">
      <div className="global-styles w-embed" />
      <Navigation />
      <main className="main-wrapper">
        {/* Hero Section */}
        <section className="section_hero-component">
          <div className="container-large">
            <div className="padding-global">
              <div className="header_top">
                <div className="overline">Privacy Policy</div>
              </div>
              <div className="header_container">
                <div className="header_left">
                  <h1 className="heading-style-h1 text-color-alternate">Shipping &amp; Returns</h1>
                </div>
                <div className="header_right"></div>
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
            <div className="marquee_mover">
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

        {/* Content Section */}
        <section id="discover" className="section_contents">
          <div className="container-large">
            <div className="padding-global">
              <div className="content_container">
                <div className="content_rt w-richtext">
                  <h2>Shipping</h2>
                  <p>We ship across the EU using carbon-neutral carriers whenever possible. Each flag is made to order, ensuring minimal waste and tailored quality. When on stock we deliver in 2 days! Please allow 7–10 business days for production and delivery. You&#39;ll receive tracking information once your item ships.</p>
                  <ul role="list">
                    <li>Standard EU shipping: 7–10 business days</li>
                    <li>Express options available at checkout (subject to availability)</li>
                    <li>Ships in 100% compostable, plant-based packaging</li>
                  </ul>
                  <p>{"\u200D"}</p>
                  <h2>Returns</h2>
                  <p>Ready-to-order products can be returned within 14 days of delivery.</p>
                  <p>Custom-made products are non-returnable unless there&#39;s an error on our part — in which case we&#39;ll gladly remake the item upon receiving proof.</p>
                  <p>{"\u200D"}</p>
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
