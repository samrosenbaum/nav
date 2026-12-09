/**
 * The NAV swag store. Edit freely: costs are in NAV points.
 * `kind: "freeze"` items are digital (applied instantly); everything else
 * notifies the fulfillment channel so enablement can ship it.
 */
export type SwagItem = {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  description: string;
  kind: "freeze" | "physical";
};

export const SWAG: SwagItem[] = [
  { id: "freeze", name: "Streak Freeze", emoji: "🧊", cost: 50, kind: "freeze", description: "Protects your streak if you miss a week. Hold up to 2." },
  { id: "stickers", name: "Sticker pack", emoji: "▲", cost: 100, kind: "physical", description: "A pack of Vercel stickers for the laptop." },
  { id: "socks", name: "Vercel socks", emoji: "🧦", cost: 250, kind: "physical", description: "Ship in comfort." },
  { id: "tee", name: "Vercel tee", emoji: "👕", cost: 500, kind: "physical", description: "The classic black triangle tee." },
  { id: "bottle", name: "Water bottle", emoji: "🥤", cost: 600, kind: "physical", description: "Insulated, triangle-branded." },
  { id: "hoodie", name: "Vercel hoodie", emoji: "🧥", cost: 1200, kind: "physical", description: "The one everyone asks about." },
];

export const MAX_FREEZES = 2;

export const getSwagItem = (id: string) => SWAG.find((s) => s.id === id);
