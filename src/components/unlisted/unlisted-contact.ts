import { BRAND } from "@/config/brand";

export type DealSide = "buy" | "sell";

/**
 * A WhatsApp link to our desk with the message already written: to buy or sell a company's
 * unlisted shares, asking for the live price (and, to buy, availability).
 */
export function dealLink(companyName: string, side: DealSide): string {
  const message =
    side === "buy"
      ? `Hello, I would like to buy ${companyName} unlisted shares. Please share the live price and availability.`
      : `Hello, I would like to sell my ${companyName} unlisted shares. Please share the live price.`;
  return `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(message)}`;
}
