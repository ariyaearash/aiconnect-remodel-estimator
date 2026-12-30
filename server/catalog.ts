// The sample price book. Every price here is invented for this demo, in whole US dollars per unit, as a low and a
// high figure. Prices stay on the server: list_work_items leaves them out, so the model picks the work without them.

export type Unit = 'sq ft' | 'linear ft' | 'each';
export type Room = 'kitchen' | 'bathroom' | 'floors' | 'walls' | 'electrical';

export interface WorkItem {
  id: string;
  name: string;
  room: Room;
  unit: Unit;
  low: number;
  high: number;
  // The largest quantity one home plausibly needs. A larger one is more likely a misread than a real job.
  maxQuantity: number;
}

export const CATALOG: readonly WorkItem[] = [
  { id: 'base-cabinets', name: 'Base cabinets, installed', room: 'kitchen', unit: 'linear ft', low: 180, high: 420, maxQuantity: 80 },
  { id: 'wall-cabinets', name: 'Wall cabinets, installed', room: 'kitchen', unit: 'linear ft', low: 150, high: 350, maxQuantity: 80 },
  { id: 'quartz-countertop', name: 'Quartz countertop', room: 'kitchen', unit: 'sq ft', low: 70, high: 130, maxQuantity: 200 },
  { id: 'tile-backsplash', name: 'Tile backsplash', room: 'kitchen', unit: 'sq ft', low: 18, high: 38, maxQuantity: 200 },
  { id: 'kitchen-sink', name: 'Kitchen sink and faucet', room: 'kitchen', unit: 'each', low: 450, high: 1100, maxQuantity: 4 },
  { id: 'tub-to-shower', name: 'Tub to shower conversion', room: 'bathroom', unit: 'each', low: 3500, high: 7500, maxQuantity: 6 },
  { id: 'bathroom-vanity', name: 'Bathroom vanity with sink', room: 'bathroom', unit: 'each', low: 700, high: 2200, maxQuantity: 10 },
  { id: 'toilet', name: 'Toilet replacement', room: 'bathroom', unit: 'each', low: 350, high: 800, maxQuantity: 10 },
  { id: 'shower-tile', name: 'Shower wall tile', room: 'bathroom', unit: 'sq ft', low: 22, high: 48, maxQuantity: 600 },
  { id: 'floor-removal', name: 'Remove old flooring', room: 'floors', unit: 'sq ft', low: 2, high: 4, maxQuantity: 6000 },
  { id: 'vinyl-plank', name: 'Vinyl plank flooring', room: 'floors', unit: 'sq ft', low: 5, high: 10, maxQuantity: 6000 },
  { id: 'floor-tile', name: 'Floor tile', room: 'floors', unit: 'sq ft', low: 14, high: 28, maxQuantity: 6000 },
  { id: 'hardwood-refinish', name: 'Refinish hardwood floor', room: 'floors', unit: 'sq ft', low: 4, high: 8, maxQuantity: 6000 },
  { id: 'interior-paint', name: 'Interior paint, wall area', room: 'walls', unit: 'sq ft', low: 2, high: 4, maxQuantity: 15000 },
  { id: 'drywall-repair', name: 'Drywall repair', room: 'walls', unit: 'sq ft', low: 4, high: 9, maxQuantity: 5000 },
  { id: 'recessed-light', name: 'Recessed light', room: 'electrical', unit: 'each', low: 150, high: 300, maxQuantity: 80 },
  { id: 'outlet', name: 'New outlet', room: 'electrical', unit: 'each', low: 140, high: 280, maxQuantity: 80 },
];

export const ROOMS = [...new Set(CATALOG.map((item) => item.room))];
export const ITEM_IDS = CATALOG.map((item) => item.id);
