import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import ArrowIcon from "@/components/ArrowIcon";
import {
  formatPrice,
  getProductBySlug,
  listProductSlugs,
  listReadyToBuyProducts,
} from "@/lib/shop";
import ProductBuyForm from "./ProductBuyForm";

export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await listProductSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};
  return {
    title: `${product.name} | Better Flags`,
    description: product.description ?? undefined,
  };
}

export default async function ProductDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [product, allProducts] = await Promise.all([
    getProductBySlug(slug),
    listReadyToBuyProducts(),
  ]);
  if (!product) notFound();

  const defaultSku =
    product.skus.find((s) => s.id === product.defaultSkuId) ?? product.skus[0];
  const heroImage = defaultSku?.mainImageUrl ?? null;
  const moreImages = defaultSku?.moreImageUrls ?? [];
  const related = allProducts.filter((p) => p.slug !== product.slug).slice(0, 4);

  return (
    <div className="page-wrapper">
      <div className="global-styles w-embed" />
      <Navigation />
      <main className="main-wrapper">
        <section className="section_flag-hero">
          <div className="container-large">
            <div className="padding-global">
              <div className="breadcrumbs">
                <Link href="/" className="breadcrumbs_text">
                  Home
                </Link>
                <span className="breadcrumbs_text"> / </span>
                <Link href="/ready-to-buy" className="breadcrumbs_text">
                  Ready to buy
                </Link>
                <span className="breadcrumbs_text"> / </span>
                <span className="breadcrumbs_text is-bold">{product.name}</span>
              </div>

              <div className="buy_container">
                <div className="buy_banner">
                  <div className="buy_banner-wrapper">
                    {heroImage && (
                      <Image
                        src={heroImage}
                        alt={product.name}
                        className="buy_img-banner"
                        priority
                        quality={90}
                        width={720}
                        height={720}
                        sizes="(max-width: 991px) 100vw, 50vw"
                        style={{ width: "100%", height: "auto" }}
                      />
                    )}
                  </div>
                  {moreImages.length > 0 && (
                    <div
                      className="moreimages"
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        width: "100%",
                        flexDirection: "row",
                        marginTop: "24px",
                        gap: "8px",
                        alignItems: "flex-start",
                      }}
                    >
                      {moreImages.map((url) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={url}
                          src={url}
                          loading="lazy"
              decoding="async"
                          alt=""
                          style={{ width: "calc(25% - 6px)", height: "auto" }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="buy_details">
                  <h2 className="heading-style-h2">{product.name}</h2>
                  {product.productFeaturesHtml && (
                    <div
                      className="flag_details-rt w-richtext"
                      dangerouslySetInnerHTML={{
                        __html: product.productFeaturesHtml,
                      }}
                    />
                  )}
                  <ProductBuyForm
                    productSlug={product.slug}
                    productName={product.name}
                    skus={product.skus}
                    defaultSkuId={product.defaultSkuId}
                  />

                  <div className="shipping_details">
                    <div className="ship_container">
                      <div className="ship_header">
                        <div className="text-size-20">Shipping</div>
                      </div>
                      <div className="ship_details">
                        <div className="ship_details-wrapper">
                          <div className="ship_rt w-richtext">
                            <p>
                              We ship across the EU using carbon-neutral
                              carriers whenever possible. Each flag is made to
                              order. Allow 7–10 business days for production
                              and delivery.
                            </p>
                            <ul role="list">
                              <li>Standard EU shipping: 7–10 business days</li>
                              <li>Express options available at checkout</li>
                              <li>
                                Ships in 100% compostable, plant-based packaging
                              </li>
                            </ul>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="ship_container">
                      <div className="ship_header">
                        <div className="text-size-20">Returns</div>
                      </div>
                      <div className="ship_details">
                        <div className="ship_details-wrapper">
                          <div className="ship_rt w-richtext">
                            <p>
                              Ready-to-order products can be returned within 14
                              days of delivery.
                            </p>
                            <p>
                              Custom-made products are non-returnable unless
                              there&apos;s an error on our part — in which case
                              we&apos;ll gladly remake the item upon receiving
                              proof.
                            </p>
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

        {related.length > 0 && (
          <section className="section_custom-flag">
            <div className="container-large">
              <div className="padding-global">
                <div className="custom_flag-container">
                  <div className="header_wrapper is-faq">
                    <h2 className="heading-style-h2">You may also like...</h2>
                  </div>
                  <div className="flags_collection is-more w-dyn-list">
                    <div
                      role="list"
                      className="flags_collection-lists is-more w-dyn-items"
                    >
                      {related.map((p) => (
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
                                    src={p.imageUrl}
                                    loading="lazy"
              decoding="async"
                                    alt={p.name}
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
                </div>
              </div>
            </div>
          </section>
        )}

        <Footer />
      </main>
    </div>
  );
}
