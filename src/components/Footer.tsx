"use client";

import Link from "next/link";

export default function Footer() {
  return (
    <section className="section_footer">
      <div className="container-large is-custom">
        <div className="padding-global is-custom">
          <div className="footer_container">
            <div className="footer_form-con">
              <Link href="/" className="footer_brand-link w-inline-block">
                <img
                  src="/images/BF-CiCLO-Logo.svg"
                  loading="lazy"
              decoding="async"
                  alt="Better Flags | CiClO Flags"
                />
              </Link>
              <div className="footer_form-block w-form">
                <form className="footer_form">
                  <div className="text-size-normal text-color-alternate">
                    No spam. Just the latest news on how we are creating a
                    better flag industry.
                  </div>
                  <div className="footer_field-wrapper">
                    <input
                      className="footer_field w-input"
                      maxLength={256}
                      name="email"
                      placeholder="Enter your email"
                      type="email"
                      required
                    />
                    <input
                      type="submit"
                      className="button is-submit w-button"
                      value="Subscribe"
                    />
                  </div>
                  <div className="text-size-small text-color-alternate is-note">
                    By subscribing you agree to with our Privacy Policy and
                    provide consent to receive updates from our company.
                  </div>
                  <div className="footnote">
                    <div className="text-size-small text-color-alternate is-note">
                      &copy; 2026 Better Flags. All rights reserved.
                    </div>
                  </div>
                </form>
              </div>
            </div>
            <div className="foote_menu-container">
              <div className="footer_menus-con">
                <div className="footer_menus">
                  <div className="footer_menu-title">sitemap</div>
                  <div className="footer_menus-wrapper">
                    <Link href="/" className="footer_link">Home</Link>
                    <Link href="/about" className="footer_link">Our Story</Link>
                    <Link href="/ready-to-buy" className="footer_link">Ready-to-Buy</Link>
                    <Link href="/custom-flags" className="footer_link">Custom Flags</Link>
                    <Link href="/sustainability" className="footer_link">Sustainability</Link>
                  </div>
                </div>
                <div className="footer_menus">
                  <div className="footer_menu-title">Get help</div>
                  <div className="footer_menus-wrapper">
                    <Link href="/resources" className="footer_link">Resources</Link>
                    <Link href="/cookies-settings" className="footer_link">Cookies Settings</Link>
                    <Link href="/privacy-policy" className="footer_link">Privacy Policy</Link>
                    <Link href="/shipping-returns" className="footer_link">Shipping &amp; Returns</Link>
                    <Link href="/contact-us" className="footer_link">Contact</Link>
                  </div>
                </div>
                <div className="footer_menus">
                  <div className="footer_menu-title">Follow Us</div>
                  <div className="footer_menus-wrapper">
                    <a href="#" className="social_link w-inline-block">
                      <div className="embed_icon w-embed">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
                          <path d="M20 10.0611C20 4.50451 15.5229 0 10 0C4.47715 0 0 4.50451 0 10.0611C0 15.0828 3.65684 19.2452 8.4375 20V12.9694H5.89844V10.0611H8.4375V7.84452C8.4375 5.32296 9.9305 3.93012 12.2146 3.93012C13.3088 3.93012 14.4531 4.12663 14.4531 4.12663V6.60261H13.1922C11.95 6.60261 11.5625 7.37822 11.5625 8.1739V10.0611H14.3359L13.8926 12.9694H11.5625V20C16.3432 19.2452 20 15.083 20 10.0611Z" fill="currentColor" />
                        </svg>
                      </div>
                      <div>Facebook</div>
                    </a>
                    <a href="#" className="social_link w-inline-block">
                      <div className="embed_icon w-embed">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none">
                          <path fillRule="evenodd" clipRule="evenodd" d="M13 0H5C2.23858 0 0 2.23858 0 5V13C0 15.7614 2.23858 18 5 18H13C15.7614 18 18 15.7614 18 13V5C18 2.23858 15.7614 0 13 0ZM16.25 13C16.2445 14.7926 14.7926 16.2445 13 16.25H5C3.20735 16.2445 1.75549 14.7926 1.75 13V5C1.75549 3.20735 3.20735 1.75549 5 1.75H13C14.7926 1.75549 16.2445 3.20735 16.25 5V13ZM13.75 5.25C14.3023 5.25 14.75 4.80228 14.75 4.25C14.75 3.69772 14.3023 3.25 13.75 3.25C13.1977 3.25 12.75 3.69772 12.75 4.25C12.75 4.80228 13.1977 5.25 13.75 5.25ZM9 4.5C6.51472 4.5 4.5 6.51472 4.5 9C4.5 11.4853 6.51472 13.5 9 13.5C11.4853 13.5 13.5 11.4853 13.5 9C13.5027 7.8057 13.0294 6.65957 12.1849 5.81508C11.3404 4.97059 10.1943 4.49734 9 4.5ZM6.25 9C6.25 10.5188 7.4812 11.75 9 11.75C10.5188 11.75 11.75 10.5188 11.75 9C11.75 7.4812 10.5188 6.25 9 6.25C7.4812 6.25 6.25 7.4812 6.25 9Z" fill="currentColor" />
                        </svg>
                      </div>
                      <div>Instagram</div>
                    </a>
                    <a href="#" className="social_link w-inline-block">
                      <div className="embed_icon w-embed">
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none">
                          <path fillRule="evenodd" clipRule="evenodd" d="M1.5 0C0.67157 0 0 0.67157 0 1.5V16.5C0 17.3284 0.67157 18 1.5 18H16.5C17.3284 18 18 17.3284 18 16.5V1.5C18 0.67157 17.3284 0 16.5 0H1.5ZM5.52076 4.00272C5.52639 4.95897 4.81061 5.54819 3.96123 5.54397C3.16107 5.53975 2.46357 4.90272 2.46779 4.00413C2.47201 3.15897 3.13998 2.47975 4.00764 2.49944C4.88795 2.51913 5.52639 3.1646 5.52076 4.00272ZM9.2797 6.76176H6.75971H6.7583V15.3216H9.4217V15.1219C9.4217 14.742 9.4214 14.362 9.4211 13.9819C9.4203 12.9681 9.4194 11.9532 9.4246 10.9397C9.426 10.6936 9.4372 10.4377 9.5005 10.2028C9.7381 9.3253 10.5271 8.7586 11.4074 8.8979C11.9727 8.9864 12.3467 9.3141 12.5042 9.8471C12.6013 10.1803 12.6449 10.5389 12.6491 10.8863C12.6605 11.9339 12.6589 12.9815 12.6573 14.0292C12.6567 14.399 12.6561 14.769 12.6561 15.1388V15.3202H15.328V15.1149C15.328 14.6629 15.3278 14.211 15.3275 13.7591C15.327 12.6296 15.3264 11.5001 15.3294 10.3702C15.3308 9.8597 15.276 9.3563 15.1508 8.8627C14.9638 8.1286 14.5771 7.5211 13.9485 7.0824C13.5027 6.77019 13.0133 6.5691 12.4663 6.5466C12.404 6.54401 12.3412 6.54062 12.2781 6.53721C11.9984 6.52209 11.7141 6.50673 11.4467 6.56066C10.6817 6.71394 10.0096 7.0641 9.5019 7.6814C9.4429 7.7522 9.3852 7.8241 9.2991 7.9314L9.2797 7.9557V6.76176ZM2.68164 15.3244H5.33242V6.76733H2.68164V15.3244Z" fill="currentColor" />
                        </svg>
                      </div>
                      <div>LinkedIn</div>
                    </a>
                    <a href="#" className="social_link w-inline-block">
                      <div className="embed_icon w-embed">
                        <svg xmlns="http://www.w3.org/2000/svg" width="21" height="15" viewBox="0 0 21 15" fill="none">
                          <path d="M19.607 2.20301C19.4931 1.78041 19.2705 1.39501 18.9614 1.08518C18.6522 0.775338 18.2673 0.551868 17.845 0.437007C16.279 0.00700739 10.014 7.59651e-06 10.014 7.59651e-06C10.014 7.59651e-06 3.75 -0.00699261 2.183 0.404007C1.76093 0.524154 1.37682 0.750785 1.06757 1.06214C0.758311 1.3735 0.534287 1.75913 0.417002 2.18201C0.00400165 3.74801 1.46514e-06 6.99601 1.46514e-06 6.99601C1.46514e-06 6.99601 -0.00399852 10.26 0.406001 11.81C0.636001 12.667 1.311 13.344 2.169 13.575C3.751 14.005 9.999 14.012 9.999 14.012C9.999 14.012 16.264 14.019 17.83 13.609C18.2525 13.4943 18.6377 13.2714 18.9477 12.9622C19.2576 12.653 19.4814 12.2682 19.597 11.846C20.011 10.281 20.014 7.03401 20.014 7.03401C20.014 7.03401 20.034 3.76901 19.607 2.20301ZM8.01 10.005L8.015 4.00501L13.222 7.01001L8.01 10.005Z" fill="currentColor" />
                        </svg>
                      </div>
                      <div>Youtube</div>
                    </a>
                  </div>
                  <div className="logo_1-wrapper">
                    <img
                      src="/images/BF-CiCLO_4.svg"
                      loading="lazy"
              decoding="async"
                      alt=""
                    />
                  </div>
                </div>
              </div>
              <img
                src="/images/BF-CiCLO-Icon_13.svg"
                loading="lazy"
              decoding="async"
                alt="Better Flags | CiClO Flags"
                className="footer_ele"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
