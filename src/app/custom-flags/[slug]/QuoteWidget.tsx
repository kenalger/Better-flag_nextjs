"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Sticky quote-builder widget + modal that lives on /custom-flags/[slug].
 *
 * Reads the user's configurator selections by watching clicks on the
 * existing option grids (which carry `data-fc-*` attributes set in the
 * server-rendered page). Markup uses the Webflow class names so the bundled
 * CSS in `better-flags.webflow.css` styles it exactly like the live page.
 */

type OptionType =
  | "model"
  | "size"
  | "pricing"
  | "configuration"
  | "accessory"
  | "delivery";

// Probo quote/order entrypoint. Override via env var when you have the
// real partner URL (e.g. `https://www.probo.com/order` or a deep-link with
// a partner key). The current selections will be appended as query params.
const PROBO_BASE_URL =
  process.env.NEXT_PUBLIC_PROBO_URL || "https://www.probo.com/quote";

type OptionData = {
  type: OptionType;
  id: string;
  name: string;
  price: number;
  quantity?: number;
  image?: string;
};

const parsePrice = (raw: string | null): number => {
  if (!raw) return 0;
  const m = raw.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
};

const parseQuantity = (raw: string | null): number => {
  if (!raw) return 0;
  const m = raw.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
};

const formatEuro = (value: number): string =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

export default function QuoteWidget({
  flagName,
  flagSlug,
}: {
  flagName: string;
  flagSlug: string;
}) {
  const [model, setModel] = useState<OptionData | null>(null);
  const [size, setSize] = useState<OptionData | null>(null);
  const [pricing, setPricing] = useState<OptionData | null>(null);
  const [configuration, setConfiguration] = useState<OptionData | null>(null);
  const [accessories, setAccessories] = useState<OptionData[]>([]);
  // Delivery is "Standard" by default to match the configurator's `.bf-dsel`
  // default class on the standard card.
  const [delivery, setDelivery] = useState<OptionData>({
    type: "delivery",
    id: "standard",
    name: "Standard Production",
    price: 0,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const widgetRef = useRef<HTMLDivElement>(null);
  // Latest selections, surfaced through a ref so the document click listener
  // (registered once) can read fresh values without re-binding on every state
  // change. Used by the Probo deep-link when "Express Production" is picked.
  const latest = useRef({
    model: null as OptionData | null,
    size: null as OptionData | null,
    pricing: null as OptionData | null,
    configuration: null as OptionData | null,
    accessories: [] as OptionData[],
    delivery: null as OptionData | null,
  });
  latest.current = { model, size, pricing, configuration, accessories, delivery };

  const buildProboUrl = () => {
    const cur = latest.current;
    const url = new URL(PROBO_BASE_URL);
    url.searchParams.set("utm_source", "betterflags");
    url.searchParams.set("utm_medium", "configurator");
    url.searchParams.set("flag_type", flagSlug);
    url.searchParams.set("flag_name", flagName);
    if (cur.model) {
      url.searchParams.set("model", cur.model.name);
    }
    if (cur.size) {
      url.searchParams.set("size", cur.size.name);
    }
    if (cur.pricing) {
      url.searchParams.set("quantity", String(cur.pricing.quantity ?? ""));
      url.searchParams.set("unit_price_eur", String(cur.pricing.price));
    }
    if (cur.configuration) {
      url.searchParams.set("configuration", cur.configuration.name);
      if (cur.configuration.price) {
        url.searchParams.set(
          "configuration_price_eur",
          String(cur.configuration.price),
        );
      }
    }
    if (cur.accessories.length > 0) {
      url.searchParams.set(
        "accessories",
        cur.accessories.map((a) => a.name).join("|"),
      );
    }
    url.searchParams.set("delivery", "express");
    return url.toString();
  };

  useEffect(() => {
    const handleClick = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>("[data-fc-option]");
      if (!el) return;
      // Ignore clicks inside the widget/modal itself.
      if (widgetRef.current && widgetRef.current.contains(el)) return;

      const type = el.getAttribute("data-fc-type") as OptionType | null;
      const id = el.getAttribute("data-fc-id");
      const name = el.getAttribute("data-fc-name") ?? "";
      if (!type || !id) return;

      const price = parsePrice(el.getAttribute("data-fc-price"));
      const quantity = parseQuantity(el.getAttribute("data-fc-quantity"));
      const image = el.getAttribute("data-fc-image") ?? undefined;
      const option: OptionData = { type, id, name, price, quantity, image };

      if (type === "model") setModel(option);
      else if (type === "size") setSize(option);
      else if (type === "pricing") setPricing(option);
      else if (type === "configuration") setConfiguration(option);
      else if (type === "accessory") {
        setAccessories((cur) =>
          cur.find((a) => a.id === id)
            ? cur.filter((a) => a.id !== id)
            : [...cur, option],
        );
      } else if (type === "delivery") {
        // Just record the delivery choice. Probo redirect (for Express) only
        // fires when the user clicks "Next Step", so they can review their
        // selection in the modal first.
        setDelivery(option);
      }
    };
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  const quantity = pricing?.quantity ?? 0;
  const perFlag = pricing?.price ?? 0;
  const accessoriesPerFlag = accessories.reduce((sum, a) => sum + a.price, 0);
  const configPrice = configuration?.price ?? 0;
  const deliveryPrice = delivery.price ?? 0;
  // Subtotal = pre-shipping cost (flags + accessories + configuration).
  const subtotal =
    quantity > 0 ? quantity * (perFlag + accessoriesPerFlag) + configPrice : 0;
  // Total = subtotal + shipping/delivery surcharge (Express adds €15).
  const total = subtotal + deliveryPrice;
  const itemCount = quantity > 0 ? quantity * (1 + accessories.length) : 0;
  const planetDonation = total * 0.01;

  // Build a clip-path polygon with `teeth` triangle teeth on the bottom
  // edge so the purple order panel ends in a torn-ticket shape.
  const ZIGZAG_TEETH = 22;
  const ZIGZAG_DEPTH = 10; // px
  const zigzagClipPath = useMemo(() => {
    const points: string[] = ["0% 0%", "100% 0%", `100% calc(100% - ${ZIGZAG_DEPTH}px)`];
    for (let i = ZIGZAG_TEETH; i >= 1; i--) {
      const tip = (((i - 0.5) / ZIGZAG_TEETH) * 100).toFixed(3);
      const valley = (((i - 1) / ZIGZAG_TEETH) * 100).toFixed(3);
      points.push(`${tip}% 100%`);
      points.push(`${valley}% calc(100% - ${ZIGZAG_DEPTH}px)`);
    }
    return `polygon(${points.join(", ")})`;
  }, []);

  const handleNextStep = () => {
    if (delivery.id === "express") {
      // Express fulfils via Probo — bounce the user there with their picks.
      window.open(buildProboUrl(), "_blank", "noopener,noreferrer");
      return;
    }
    setModalOpen(true);
  };

  const summaryChip = useMemo(() => {
    const left = [model?.name, configuration?.name].filter(Boolean).join("");
    const right = size?.name;
    return [left, right].filter(Boolean).join(" + ");
  }, [model, configuration, size]);

  return (
    <div ref={widgetRef}>
      {/* Floating widget */}
      <div className="next-step">
        <div className="product-name">
          <div className="item-list">
            {summaryChip || (
              <span style={{ opacity: 0.6 }}>{flagName}</span>
            )}
          </div>
          {accessories.length > 0 && (
            <div
              className="accesories-lists"
              style={{ marginTop: 6, fontSize: 12, color: "#7e6f67" }}
            >
              {accessories
                .map((a) => `${a.name} x${quantity || 1}`)
                .join(", ")}
            </div>
          )}
        </div>
        <div className="product-detail">
          <div className="text-block-36">
            Total (
            <strong className="total-items">{itemCount} items</strong>){" "}
            <strong className="total-price">{formatEuro(total)}</strong>{" "}
            excl. VAT
          </div>
        </div>
        <div
          className="next-step-button"
          role="button"
          tabIndex={0}
          onClick={handleNextStep}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") handleNextStep();
          }}
          style={{ cursor: "pointer" }}
        >
          <div className="text-block-35">Next Step</div>
          <span aria-hidden style={{ color: "#fff", fontWeight: 700 }}>
            →
          </span>
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div
          className="submit-container"
          onClick={() => setModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(20,20,20,0.35)",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            className="submit-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ position: "relative", maxHeight: "92vh", overflow: "auto" }}
          >
            <div
              className="div-block-20"
              style={{
                background: "#1a1a1a",
                padding: "16px 24px",
                borderTopLeftRadius: 10,
                borderTopRightRadius: 10,
              }}
            >
              <div
                className="div-block-21"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                }}
              >
                <a
                  className="brand_link w-nav-brand"
                  href="/"
                  style={{ display: "inline-flex", alignItems: "center" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/690720ccd8473b6eae9988d4_Better%20flags%20logo.svg"
                    alt="Better Flags"
                    loading="lazy"
                    style={{ height: 56, width: "auto" }}
                  />
                </a>
                <div
                  className="close-modal"
                  role="button"
                  tabIndex={0}
                  onClick={() => setModalOpen(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ")
                      setModalOpen(false);
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <div className="close">
                    <strong className="bold-text-7" style={{ color: "#fff" }}>
                      X
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="order-container">
              <div
                className="order-detail"
                style={{
                  paddingBottom: 28 + ZIGZAG_DEPTH,
                  clipPath: zigzagClipPath,
                  WebkitClipPath: zigzagClipPath,
                  borderRadius: 10,
                }}
              >
                <div
                  className="text-block-41"
                  style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}
                >
                  Order Summary
                </div>

                <div className="item-box">
                  <div className="item-container">
                    <div className="text-block-42">Model</div>
                    <div className="model-item">{model?.name ?? "—"}</div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Size</div>
                    <div className="size-item">{size?.name ?? "—"}</div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Configuration</div>
                    <div className="configuration-item">
                      {configuration?.name ?? "Flag Only"}
                    </div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Quantity</div>
                    <div className="quantity-item">
                      {quantity > 0 ? `${quantity}x` : "—"}
                    </div>
                  </div>
                  <div className="item-container">
                    <div className="text-block-42">Delivery</div>
                    <div className="quantity-item">{delivery.name}</div>
                  </div>
                </div>

                {accessories.length > 0 && (
                  <div
                    className="accesories-box"
                    style={{ marginTop: 12 }}
                  >
                    <div className="item-container">
                      <div className="text-block-42">Accessories:</div>
                    </div>
                    {accessories.map((a) => (
                      <div
                        key={a.id}
                        className="accesories-list-container"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "6px 0",
                        }}
                      >
                        {a.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={a.image}
                            alt=""
                            width={50}
                            height={50}
                            loading="lazy"
                            className="accessories-image-selected"
                            style={{
                              background: "#fff",
                              borderRadius: 6,
                              objectFit: "contain",
                            }}
                          />
                        )}
                        <div
                          className="accesories-item"
                          style={{ color: "#fff", fontSize: 14 }}
                        >
                          {a.name} x{quantity || 1}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="item-details">
                  <div className="item-detail-box">
                    <div className="text-block-42">Subtotal</div>
                    <div className="subotal-price">{formatEuro(subtotal)}</div>
                  </div>
                  <div className="item-detail-box">
                    <div className="text-block-42">Shipping</div>
                    <div className="text-block-42">
                      {deliveryPrice > 0
                        ? `+${formatEuro(deliveryPrice)}`
                        : "Free"}
                    </div>
                  </div>
                  <div className="item-detail-box">
                    <div className="text-block-45">Total</div>
                    <div className="total-overlall-price">
                      {formatEuro(total)}
                    </div>
                  </div>
                  <div className="text-block-44">excl. VAT</div>
                </div>

                <div
                  className="_1--planet-logo"
                  style={{
                    marginTop: 14,
                    color: "#fff",
                    textAlign: "center",
                    fontSize: 13,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div className="text-block-46">
                    <em>1% donation to planet earth &quot;</em>
                    <strong className="_1percentoftotal">
                      <em>{formatEuro(planetDonation)}</em>
                    </strong>
                    <em>&quot;</em>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://cdn.prod.website-files.com/69071a748be5e6bc17b6eb12/695deb4b274d6e234b5a664f_Logo.svg"
                    alt="1% For The Planet"
                    loading="lazy"
                    style={{ width: 130, height: "auto" }}
                  />
                </div>
              </div>

              <div className="customer-form">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    alert(
                      `Quote submitted for ${flagName}. (Stub — wire to your backend.)`,
                    );
                    setModalOpen(false);
                  }}
                >
                  <label
                    htmlFor="qw-name"
                    className="field-label-2 submit-buttons"
                  >
                    Name *
                  </label>
                  <input
                    id="qw-name"
                    name="name"
                    required
                    placeholder="Your full name"
                    className="text-field w-input"
                    type="text"
                    maxLength={256}
                  />
                  <label htmlFor="qw-company" className="field-label-3">
                    Company Name
                  </label>
                  <input
                    id="qw-company"
                    name="company"
                    placeholder="Your company name (optional)"
                    className="text-field-2 w-input"
                    type="text"
                    maxLength={256}
                  />
                  <label htmlFor="qw-phone" className="field-label-4">
                    Phone Number *
                  </label>
                  <input
                    id="qw-phone"
                    name="phone"
                    required
                    placeholder="+31 6 1234567"
                    className="text-field-3 w-input"
                    type="tel"
                    maxLength={256}
                  />
                  <label htmlFor="qw-email" className="field-label-5">
                    Email Address *
                  </label>
                  <input
                    id="qw-email"
                    name="email"
                    required
                    className="text-field-4 w-input"
                    type="email"
                    maxLength={256}
                  />
                  <label htmlFor="qw-design" className="field-label-6">
                    Upload Your Design (optional)
                  </label>
                  <label className="upload-file" style={{ cursor: "pointer" }}>
                    <div className="uploaded-file">
                      Click to upload design file
                    </div>
                    <input id="qw-design" name="design" type="file" hidden />
                  </label>
                  <div className="text-block-38">
                    Accepted formats: PDF, AI, EPS, PNG, JPG
                  </div>
                  <div className="submit-buttons">
                    <div
                      className="keep-shopping"
                      role="button"
                      tabIndex={0}
                      onClick={() => setModalOpen(false)}
                      style={{ cursor: "pointer" }}
                    >
                      <div>Keep Shopping</div>
                    </div>
                    <input
                      type="submit"
                      className="submit-button w-button"
                      value="Submit Request"
                    />
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
