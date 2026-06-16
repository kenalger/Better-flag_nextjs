"use client";

import { useMemo, useState } from "react";
import { formatPrice, shortSkuLabel, type ProductSku } from "@/lib/shop";
import { openCart, useCart } from "@/lib/cart";

type Props = {
  productSlug: string;
  productName: string;
  skus: ProductSku[];
  defaultSkuId: string | null;
};

export default function ProductBuyForm({
  productSlug,
  productName,
  skus,
  defaultSkuId,
}: Props) {
  const initialId =
    skus.find((s) => s.id === defaultSkuId)?.id ?? skus[0]?.id ?? "";
  const [skuId, setSkuId] = useState(initialId);
  const [quantity, setQuantity] = useState(1);
  const { addRtbItem } = useCart();

  const selectedSku = useMemo(
    () => skus.find((s) => s.id === skuId) ?? null,
    [skus, skuId],
  );

  const unitPrice = selectedSku?.priceValue ?? null;
  const currency = selectedSku?.priceCurrency ?? "EUR";
  const totalPrice =
    unitPrice !== null ? unitPrice * Math.max(1, quantity) : null;

  const handleAddToCart = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedSku) return;
    addRtbItem({
      productSlug,
      productName,
      skuId: selectedSku.id,
      skuLabel: shortSkuLabel(selectedSku.name, productName),
      imageUrl: selectedSku.mainImageUrl,
      unitPrice: selectedSku.priceValue ?? 0,
      currency: selectedSku.priceCurrency,
      quantity: Math.max(1, quantity),
      catalogSku: selectedSku.skuCode,
      weightGrams: selectedSku.weightGrams,
    });
    openCart();
  };

  return (
    <>
      <div className="p_price">{formatPrice(totalPrice, currency)}</div>

      <div>
        <form
          className="w-commerce-commerceaddtocartform"
          onSubmit={handleAddToCart}
        >
          <div className="div-block-4">
            <div role="group">
              <label htmlFor="size-select">Sizes</label>
              <select
                id="size-select"
                className="w-select"
                value={skuId}
                onChange={(e) => setSkuId(e.target.value)}
                required
              >
                {skus.map((sku) => (
                  <option key={sku.id} value={sku.id}>
                    {shortSkuLabel(sku.name, productName)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="quantity" className="field-label">
                Quantity
              </label>
              <input
                id="quantity"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => {
                  const next = parseInt(e.target.value, 10);
                  setQuantity(Number.isFinite(next) && next > 0 ? next : 1);
                }}
                className="w-commerce-commerceaddtocartquantityinput quantity"
              />
            </div>
          </div>
          <input
            type="submit"
            className="w-commerce-commerceaddtocartbutton add-to-cart-button"
            value="Add to Cart"
            disabled={!selectedSku}
          />
        </form>
      </div>
    </>
  );
}
