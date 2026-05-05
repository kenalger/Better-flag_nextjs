/**
 * Intervlag order XML generator.
 * Matches the structure described in their XML Infosheet:
 *
 *   <order_detail>
 *     <id>...</id>
 *     <quantity_production_items>...</quantity_production_items>
 *     <production>
 *       <item>
 *         <production_item_number>1</production_item_number>
 *         <sku>RV-115-150x100-1-3-[WLK+L]</sku>
 *         <brandtag>yes</brandtag>
 *         <cpdf_url>https://...</cpdf_url>
 *         <id_reference_label>...</id_reference_label>
 *       </item>
 *     </production>
 *     <shipping>
 *       <shipping_method>DHL</shipping_method>
 *       <packaging_type>NEUTRAL</packaging_type>
 *       <shipping_address>
 *         <companyname>...</companyname>
 *         <contactperson>...</contactperson>
 *         <deliveryemail>...</deliveryemail>
 *         <deliveryphone>...</deliveryphone>
 *         <streetname>...</streetname>
 *         <housenumber>...</housenumber>
 *         <addition></addition>
 *         <postalcode>...</postalcode>
 *         <city>...</city>
 *         <country>...</country>
 *       </shipping_address>
 *     </shipping>
 *   </order_detail>
 */

const escape = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export type IntervlagOrderItem = {
  productionItemNumber: number;
  sku: string;
  brandtag: boolean;
  designPdfUrl: string;
  designReferenceLabel: string;
};

export type IntervlagShippingAddress = {
  companyName?: string;
  contactPerson: string;
  email: string;
  phone: string;
  streetName: string;
  houseNumber: string;
  addition?: string;
  postalCode: string;
  city: string;
  country: string;
};

export type IntervlagOrder = {
  reference: string;
  items: IntervlagOrderItem[];
  shippingMethod: string;
  packagingType: "NEUTRAL" | string;
  address: IntervlagShippingAddress;
};

export function buildIntervlagXml(order: IntervlagOrder): string {
  const totalQty = order.items.reduce(
    (sum, _i) => sum + 1, // One row per item, regardless of quantity
    0,
  );

  const itemsXml = order.items
    .map(
      (item) => `    <item>
      <production_item_number>${item.productionItemNumber}</production_item_number>
      <sku>${escape(item.sku)}</sku>
      <brandtag>${item.brandtag ? "yes" : "no"}</brandtag>
      <cpdf_url>${escape(item.designPdfUrl)}</cpdf_url>
      <id_reference_label>${escape(item.designReferenceLabel)}</id_reference_label>
    </item>`,
    )
    .join("\n");

  const a = order.address;

  return `<?xml version="1.0" encoding="UTF-8"?>
<order_detail>
  <id>${escape(order.reference)}</id>
  <quantity_production_items>${totalQty}</quantity_production_items>
  <production>
${itemsXml}
  </production>
  <shipping>
    <shipping_method>${escape(order.shippingMethod)}</shipping_method>
    <packaging_type>${escape(order.packagingType)}</packaging_type>
    <shipping_address>
      <companyname>${escape(a.companyName ?? "")}</companyname>
      <contactperson>${escape(a.contactPerson)}</contactperson>
      <deliveryemail>${escape(a.email)}</deliveryemail>
      <deliveryphone>${escape(a.phone)}</deliveryphone>
      <streetname>${escape(a.streetName)}</streetname>
      <housenumber>${escape(a.houseNumber)}</housenumber>
      <addition>${escape(a.addition ?? "")}</addition>
      <postalcode>${escape(a.postalCode)}</postalcode>
      <city>${escape(a.city)}</city>
      <country>${escape(a.country)}</country>
    </shipping_address>
  </shipping>
</order_detail>
`;
}

/** Pick a sane Intervlag shipping_method from delivery + country. */
export function pickShippingMethod(args: {
  deliveryChoice: string; // "standard" | "express"
  country: string;
}): string {
  // Doc says NL/BE support 12-uur, brievenbus, and standard DHL; DE only DHL.
  if (args.deliveryChoice === "express") {
    if (
      ["NL", "Netherlands", "BE", "Belgium"].some((c) =>
        args.country.toLowerCase().includes(c.toLowerCase()),
      )
    ) {
      return "DHL voor 12 uur levering";
    }
    return "DHL";
  }
  return "DHL";
}
