import Image from "next/image";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";

export default function PrivacyPolicy() {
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
                  <h1 className="heading-style-h1 text-color-alternate">Privacy Policy</h1>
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
                  <p><strong>Effective date: 09.12.2025</strong></p>
                  <h3><strong>1. Introduction</strong></h3>
                  <p>At <strong>Better Flags</strong>, your trust matters. This Privacy Policy outlines how we collect, use, store, and protect your personal information in accordance with EU data protection laws, including the GDPR.</p>
                  <h3><strong>2. Information We Collect</strong></h3>
                  <h5><strong>a. Information You Provide</strong></h5>
                  <ul role="list">
                    <li>Contact details (name, email, address) when you place an order, submit a form, or subscribe to our newsletter.</li>
                    <li>Any custom artwork, design files, or content submitted for custom flag production or collaborations.<br /><br /></li>
                  </ul>
                  <h5><strong>b. Automatically Collected Information</strong></h5>
                  <ul role="list">
                    <li>Website usage data such as IP address, device type, and browsing behavior.</li>
                    <li>Cookies used for site performance, analytics, and user experience.<br /><br /></li>
                  </ul>
                  <h5><strong>c. Third-Party Sources</strong></h5>
                  <ul role="list">
                    <li>Information provided by payment processors, shipping carriers, and trusted marketing partners — all handled securely and lawfully.<br /><br /></li>
                  </ul>
                  <h3><strong>3. How We Use Your Information</strong></h3>
                  <h5><strong>Essential Purposes (Legal Basis)</strong></h5>
                  <ul role="list">
                    <li>Process and fulfill orders, including production, shipping, and delivery.</li>
                    <li>Provide customer support and manage inquiries or product concerns.</li>
                    <li>Comply with legal obligations (tax requirements, billing, regulatory notices).<br /><br /></li>
                  </ul>
                  <h5><strong>Additional Purposes (With Consent)</strong></h5>
                  <ul role="list">
                    <li>Send newsletters, product updates, or offers (you may unsubscribe at any time).</li>
                    <li>Improve our services, website, and product experience using aggregated analytics.<br /><br /></li>
                  </ul>
                  <h3><strong>4. Data Sharing &amp; Third Parties</strong></h3>
                  <ul role="list">
                    <li><strong>Service Providers:</strong> We securely share personal data with third parties such as payment gateways, shipment partners, and email service providers — always under data-processing agreements.</li>
                    <li><strong>Legal Compliance:</strong> We may disclose information if required to meet regulatory or legal obligations.</li>
                    <li><strong>No Sale of Personal Data:</strong> Better Flags does not and will not sell your personal information.<br /><br /></li>
                  </ul>
                  <h3><strong>5. International Data Transfers</strong></h3>
                  <p>If personal data is transferred outside the EU (e.g., to servers or service providers), we ensure legal safeguards such as Standard Contractual Clauses to maintain GDPR-level protection.</p>
                  <h3><strong>6. Your Rights</strong></h3>
                  <p>Under GDPR, you have the right to:</p>
                  <ul role="list">
                    <li>Access, correct, or request deletion of your personal data.</li>
                    <li>Withdraw consent at any time for marketing or optional data processing.</li>
                    <li>Request restriction or object to certain forms of processing.</li>
                    <li>File a complaint with your local supervisory authority.<br /><br /></li>
                  </ul>
                  <h3><strong>7. Data Retention</strong></h3>
                  <ul role="list">
                    <li>Personal data is retained only as long as necessary for processing orders, fulfilling legal obligations, or providing customer support.</li>
                    <li>Marketing-related data is kept until you unsubscribe or request removal.<br /><br /></li>
                  </ul>
                  <h3><strong>8. Cookies &amp; Tracking Technologies</strong></h3>
                  <p>We use cookies to ensure proper site functionality, analytics, and improved user experience.<br /> You can adjust your cookie preferences through your browser or our site&#39;s cookie banner.<br /> We do not use third-party tracking cookies without explicit consent.</p>
                  <h3><strong>9. Children&#39;s Privacy</strong></h3>
                  <p>Our website and services are not intended for individuals under the age of 16, and we do not knowingly collect personal data from minors.</p>
                  <h3><strong>10. Changes to This Policy</strong></h3>
                  <p>We may update this Privacy Policy from time to time. Significant updates will be communicated via email or site notifications. The &quot;Last Updated&quot; date will always reflect the latest revision.</p>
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
