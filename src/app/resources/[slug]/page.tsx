import { notFound } from "next/navigation";
import Link from "next/link";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import {
  formatResourceDate,
  formatResourceDateLong,
  getResourceBySlug,
  listResources,
  listResourceSlugs,
} from "@/lib/shop";

export const revalidate = 300;

const PRESS_BADGE_STYLE: React.CSSProperties = {
  backgroundColor: "#FFD700",
  color: "#FFFFFF",
  fontWeight: 700,
};
const categoryStyle = (label: string | null): React.CSSProperties | undefined =>
  label?.trim().toLowerCase() === "press" ? PRESS_BADGE_STYLE : undefined;

export async function generateStaticParams() {
  const slugs = await listResourceSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const r = await getResourceBySlug(slug);
  if (!r) return {};
  return {
    title: `${r.name} | Better Flags`,
    description: r.excerpt ?? undefined,
  };
}

const BackArrow = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
  >
    <path
      d="M9.74158 4.44824C9.67454 4.44826 9.62356 4.46878 9.57166 4.52051L6.27478 7.81738C6.23896 7.85329 6.22201 7.8817 6.21423 7.90039C6.20441 7.92407 6.19861 7.95099 6.19861 7.9834C6.19865 8.0158 6.20437 8.04273 6.21423 8.06641C6.22205 8.08516 6.23878 8.1134 6.27478 8.14941L9.58826 11.4619C9.63996 11.5135 9.68402 11.5283 9.73767 11.5264C9.80052 11.5241 9.85511 11.5027 9.91248 11.4453C9.96447 11.3933 9.98474 11.3416 9.98474 11.2744C9.98468 11.2074 9.96426 11.1564 9.91248 11.1045L6.79138 7.9834L7.02673 7.74707L9.92908 4.84473C9.9806 4.79306 9.99451 4.74895 9.99255 4.69531C9.99026 4.63247 9.96985 4.57788 9.91248 4.52051C9.8604 4.46845 9.80883 4.44824 9.74158 4.44824Z"
      fill="white"
      stroke="white"
      strokeWidth="0.666667"
    />
  </svg>
);

const ShareIcons = ({ light = true }: { light?: boolean }) => {
  const fill = light ? "white" : "currentColor";
  return (
    <div className="share_wrapper">
      <a href="#" className="share_link w-inline-block" aria-label="Copy link">
        <div className="embed_icon w-embed">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
          >
            <path
              d="M3.51828 16.4816C3.90484 16.8687 4.36409 17.1756 4.86963 17.3847C5.37517 17.5938 5.91704 17.7009 6.46411 17.6999C7.01131 17.7009 7.5533 17.5938 8.05897 17.3847C8.56464 17.1756 9.02404 16.8687 9.41078 16.4816L11.7674 14.1241L10.5891 12.9458L8.23245 15.3033C7.76284 15.7708 7.12717 16.0333 6.46453 16.0333C5.80189 16.0333 5.16622 15.7708 4.69661 15.3033C4.2287 14.8339 3.96595 14.1981 3.96595 13.5354C3.96595 12.8726 4.2287 12.2368 4.69661 11.7674L7.05411 9.41078L5.87578 8.23245L3.51828 10.5891C2.73812 11.3712 2.29999 12.4307 2.29999 13.5354C2.29999 14.64 2.73812 15.6996 3.51828 16.4816ZM16.4816 9.41078C17.2614 8.62852 17.6992 7.56905 17.6992 6.46453C17.6992 5.36002 17.2614 4.30054 16.4816 3.51828C15.6996 2.73812 14.64 2.29999 13.5354 2.29999C12.4307 2.29999 11.3712 2.73812 10.5891 3.51828L8.23245 5.87578L9.41078 7.05411L11.7674 4.69661C12.2371 4.22911 12.8727 3.96664 13.5354 3.96664C14.198 3.96664 14.8337 4.22911 15.3033 4.69661C15.7712 5.16601 16.0339 5.80175 16.0339 6.46453C16.0339 7.12731 15.7712 7.76305 15.3033 8.23245L12.9458 10.5891L14.1241 11.7674L16.4816 9.41078Z"
              fill={fill}
            />
            <path
              d="M7.05327 14.125L5.8741 12.9467L12.9466 5.87502L14.1249 7.05419L7.05327 14.125Z"
              fill={fill}
            />
          </svg>
        </div>
      </a>
      <a href="#" className="share_link w-inline-block" aria-label="LinkedIn">
        <div className="embed_icon w-embed">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
          >
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M3.75 2.70221C3.05964 2.70221 2.5 3.26185 2.5 3.95221V16.4522C2.5 17.1425 3.05964 17.7022 3.75 17.7022H16.25C16.9403 17.7022 17.5 17.1425 17.5 16.4522V3.95221C17.5 3.26185 16.9403 2.70221 16.25 2.70221H3.75ZM7.10063 6.03781C7.10532 6.83468 6.50884 7.3257 5.80102 7.32218C5.13422 7.31867 4.55298 6.78781 4.55649 6.03898C4.56001 5.33468 5.11665 4.76867 5.8397 4.78508C6.57329 4.80148 7.10532 5.33938 7.10063 6.03781ZM10.2331 8.33701H8.13309V15.4702H10.3514V11.8186C10.355 11.6135 10.3643 11.4003 10.4171 11.2045C10.6151 10.4733 11.2726 10.001 12.0062 10.1171C12.4772 10.1909 12.7889 10.464 12.9202 10.9081C13.0011 11.1858 13.0374 11.4846 13.0409 11.7741C13.0504 12.6471 13.0491 13.5201 13.0477 14.3932V15.469H15.2733V11.344C15.2757 10.9186 15.23 10.4991 15.1257 10.0878C14.9698 9.47604 14.6476 8.96979 14.1237 8.60421C13.7522 8.34403 13.3444 8.17646 12.8886 8.15771C12.4987 8.13728 12.2617 8.12448 12.0389 8.16943C11.4014 8.29716 10.8413 8.58896 10.4182 9.10338L10.2331 9.33196V8.33701ZM4.7347 15.4725H6.94368V8.34165H4.7347V15.4725Z"
              fill={fill}
            />
          </svg>
        </div>
      </a>
      <a href="#" className="share_link w-inline-block" aria-label="X">
        <div className="embed_icon w-embed">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
          >
            <path
              d="M14.3134 3.53558H16.6135L11.5884 9.18342L17.5 16.8689H12.8713L9.24592 12.2077L5.09769 16.8689H2.7962L8.17097 10.8279L2.5 3.53558H7.24621L10.5232 7.7961L14.3134 3.53558ZM13.5061 15.5151H14.7807L6.55367 4.81832H5.186L13.5061 15.5151Z"
              fill={fill}
            />
          </svg>
        </div>
      </a>
      <a href="#" className="share_link w-inline-block" aria-label="Facebook">
        <div className="embed_icon w-embed">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
          >
            <path
              d="M18.3334 10.2531C18.3334 5.62265 14.6024 1.8689 10 1.8689C5.39765 1.8689 1.66669 5.62265 1.66669 10.2531C1.66669 14.4379 4.71405 17.9066 8.69794 18.5356V12.6767H6.58205V10.2531H8.69794V8.406C8.69794 6.3047 9.9421 5.144 11.8455 5.144C12.7574 5.144 13.7109 5.30775 13.7109 5.30775V7.37107H12.6602C11.625 7.37107 11.3021 8.01741 11.3021 8.68048V10.2531H13.6133L13.2439 12.6767H11.3021V18.5356C15.286 17.9066 18.3334 14.4381 18.3334 10.2531Z"
              fill={fill}
            />
          </svg>
        </div>
      </a>
    </div>
  );
};

export default async function ResourceDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [r, all] = await Promise.all([getResourceBySlug(slug), listResources()]);
  if (!r) notFound();

  const related = all.filter((x) => x.slug !== r.slug).slice(0, 3);

  return (
    <div className="page-wrapper">
      <div className="global-styles w-embed" />
      <Navigation />
      <main className="main-wrapper">
        <section className="section_resource-template">
          <div className="resource_hero-banner">
            {r.thumbnailUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={r.thumbnailUrl}
                loading="lazy"
                alt={r.name}
                sizes="100vw"
                className="resource_banner-image"
              />
            )}
            <div className="resource_overlay" />
          </div>
          <div className="container-large">
            <div className="padding-global">
              <div className="resource_header">
                <Link href="/resources" className="back_btn w-inline-block">
                  <div className="embed_icon w-embed">
                    <BackArrow />
                  </div>
                  <div>back to list of blog</div>
                </Link>
                <h1 className="heading-style-h1 text-color-alternate">
                  {r.name}
                </h1>
                <div className="resource_header-bottom">
                  <div className="resource_date-details is-header">
                    <div>{formatResourceDateLong(r.publishedAt)}</div>
                    {r.timeToRead && (
                      <>
                        <div>•</div>
                        <div>{r.timeToRead}</div>
                      </>
                    )}
                  </div>
                  <div className="share_container">
                    <div className="text-size-normal text-weight-semibold text-color-alternate">
                      Share this post:
                    </div>
                    <ShareIcons />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section_resource is-contents">
          <div className="container-large">
            <div className="padding-global">
              <div className="resource_contents-wrapper">
                {r.contentsHtml && (
                  <div
                    className="resource_rt w-richtext"
                    dangerouslySetInnerHTML={{ __html: r.contentsHtml }}
                  />
                )}
                <div className="resource_header-bottom is-bot">
                  <div className="share_container is-bot">
                    <div className="text-size-normal text-weight-semibold">
                      Share this post:
                    </div>
                    <ShareIcons light={false} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {related.length > 0 && (
          <section className="section_resource is-list">
            <div className="container-large">
              <div className="padding-global">
                <div className="header_wrapper is-explore">
                  <h2 className="heading-style-h2">
                    Explore Our Latest Insights
                  </h2>
                  <div className="btn_wrapper is-desk">
                    <Link
                      href="/resources"
                      style={{ color: "rgb(11,11,11)" }}
                      className="button is-ghost w-inline-block"
                    >
                      <div className="btn_text">View all</div>
                      <div className="btn_overlay" />
                    </Link>
                  </div>
                </div>
                <div className="resouce_collection w-dyn-list">
                  <div
                    role="list"
                    className="resource_collection-list w-dyn-items"
                  >
                    {related.map((item) => (
                      <div
                        key={item.id}
                        role="listitem"
                        className="resource_item w-dyn-item"
                      >
                        <Link
                          href={`/resources/${item.slug}`}
                          className="resouce_card is-list w-inline-block"
                        >
                          <div className="resource_banner is-list">
                            {item.thumbnailUrl && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.thumbnailUrl}
                                loading="lazy"
                                alt={item.name}
                                className="resource_img-thumbnail"
                              />
                            )}
                            {item.categoryName && (
                              <div
                                className="resource_category is-list"
                                style={categoryStyle(item.categoryName)}
                              >
                                {item.categoryName}
                              </div>
                            )}
                          </div>
                          <div className="resource_contents is-list">
                            <div className="resource_top-details">
                              <div className="resource_date-details">
                                <div>{formatResourceDate(item.publishedAt)}</div>
                                {item.timeToRead && (
                                  <>
                                    <div>•</div>
                                    <div>{item.timeToRead}</div>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="resource_bottom-details">
                              <h2 className="heading-style-h3">{item.name}</h2>
                              {item.excerpt && (
                                <p className="text-size-normal">
                                  {item.excerpt}
                                </p>
                              )}
                            </div>
                          </div>
                        </Link>
                      </div>
                    ))}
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
