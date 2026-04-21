import Image from "next/image";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";

export default function CookiesSettings() {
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
                  <h1 className="heading-style-h1 text-color-alternate">Cookies Settings</h1>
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
                  <p>At <strong>Better Flags</strong>, we use cookies to ensure our website works properly, to improve your experience, and to help us understand how our content performs. You&#39;re in control — this page lets you manage which types of cookies you want to allow.</p>
                  <p>Your privacy matters, and no cookies (except the essential ones) are activated without your consent.</p>
                  <h3><strong>1. What Are Cookies?</strong></h3>
                  <p>Cookies are small files stored on your device that help websites function, load faster, and remember your preferences. Some cookies are essential for the site to work, while others help us improve performance or deliver relevant content.</p>
                  <h3><strong>2. Cookie Categories</strong></h3>
                  <h5><strong>Essential Cookies</strong></h5>
                  <p>These cookies are necessary for the website to function. Without them, features like checkout, security, and basic navigation wouldn&#39;t work.<br /> <strong>Always active.</strong></p>
                  <p>Examples:</p>
                  <ul role="list">
                    <li>Session management</li>
                    <li>Cart functionality</li>
                    <li>Security and fraud prevention<br /><br /></li>
                  </ul>
                  <h5><strong>Performance &amp; Analytics Cookies</strong></h5>
                  <p>These cookies help us understand how visitors use our site — which pages they visit, how long they stay, and where they experience issues. The data is aggregated and anonymous.<br /> <strong>You choose whether to allow them.</strong></p>
                  <p>Used for:</p>
                  <ul role="list">
                    <li>Website performance insights</li>
                    <li>Improving user experience</li>
                    <li>Error tracking<br /><br /></li>
                  </ul>
                  <h5><strong>Functional Cookies</strong></h5>
                  <p>These cookies allow the site to remember your preferences so the experience feels smoother and more personalized.<br /> <strong>Optional.</strong></p>
                  <p>Used for:</p>
                  <ul role="list">
                    <li>Remembering language or location preferences</li>
                    <li>Saved settings or preferences<br /><br /></li>
                  </ul>
                  <h5><strong>Marketing &amp; Advertising Cookies</strong></h5>
                  <p>These cookies allow us or trusted partners to deliver relevant ads, measure campaigns, and understand browsing interests.<br /> We only use these with your explicit consent.<br /> <strong>Optional.</strong></p>
                  <p>Used for:</p>
                  <ul role="list">
                    <li>Personalized advertising</li>
                    <li>Measuring marketing effectiveness</li>
                    <li>Managing audience insights<br /><br /></li>
                  </ul>
                  <h3><strong>3. Managing Your Cookie Preferences</strong></h3>
                  <p>You can toggle each category (except essential cookies) using the controls on this page.<br /> Your preferences can be changed at any time, and updates will take effect immediately.</p>
                  <p>You can also manage or delete cookies through your browser settings:</p>
                  <ul role="list">
                    <li>Chrome</li>
                    <li>Safari</li>
                    <li>Firefox</li>
                    <li>Edge<br /><br /></li>
                  </ul>
                  <p>(Each browser offers step-by-step instructions.)</p>
                  <h3><strong>4. Third-Party Cookies</strong></h3>
                  <p>Some cookies come from trusted third parties that support analytics, marketing, or embedded content. These partners process data under strict agreements and never access personal information without consent.</p>
                  <p>Examples may include:</p>
                  <ul role="list">
                    <li>Analytics tools<br /><br /></li>
                    <li>Marketing platforms<br /><br /></li>
                    <li>Embedded media services<br /><br /></li>
                  </ul>
                  <p>Full details are available in our <strong>Privacy Policy</strong>.</p>
                  <h3><strong>5. How Long We Store Cookies</strong></h3>
                  <p>Different cookies have different lifespans. Some expire when you close your browser, while others remain for a set period unless manually deleted. We keep each cookie only as long as necessary for its purpose.</p>
                  <h3><strong>6. Changes to This Cookie Policy</strong></h3>
                  <p>We may update this policy if our cookie practices change. The &quot;Last Updated&quot; date will always tell you when the latest changes were made.</p>
                  <p><strong>Last Updated: 09.12.2025</strong></p>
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
