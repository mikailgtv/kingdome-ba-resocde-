import { WORLD } from "../config";

export interface Treasure {
  id: string;
  x: number;
  value: number;
  kind: "coin" | "cache";
}

// Signed distances from the gate, in art pixels. IDs are independent of table order.
const coins = [
  [-1385, 10], [-1362, 10], [-1150, 5], [-909, 5], [-887, 5], [-702, 10],
  [-495, 5], [-472, 5], [-346, 10], [-193, 10], [-170, 10],
  [104, 10], [127, 10], [150, 10], [413, 5], [436, 5], [566, 10],
  [842, 5], [865, 5], [1008, 10], [1281, 5], [1304, 5], [1430, 10],
];
const caches = [
  [-1525, 35], [-1032, 30], [-610, 35], [-115, 30],
  [363, 30], [717, 35], [1140, 30], [1530, 35],
];

function place(rows: number[][], kind: Treasure["kind"]): Treasure[] {
  return rows.map(([dx, value]) => ({ id: `${kind}:${dx}`, x: WORLD.castleX + dx, value, kind }));
}

export const TREASURE = [...place(coins, "coin"), ...place(caches, "cache")].sort((a, b) => a.x - b.x);
export const PICKUP_SECONDS = 0.95;

export class Collectibles {
  private taken = new Set<string>();
  readonly bursts: { item: Treasure; age: number }[] = [];

  has(item: Treasure) {
    return this.taken.has(item.id);
  }

  get ids() {
    return Array.from(this.taken);
  }

  restore(ids: string[]) {
    this.taken = new Set(TREASURE.filter((item) => ids.includes(item.id)).map((item) => item.id));
    this.bursts.length = 0;
  }

  update(dt: number, fromX: number, toX: number) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      if ((this.bursts[i].age += dt) >= PICKUP_SECONDS) this.bursts.splice(i, 1);
    }
    let amount = 0;
    for (const item of TREASURE) {
      const reach = item.kind === "coin" ? 10 : 15;
      if (item.x < Math.min(fromX, toX) - reach || item.x > Math.max(fromX, toX) + reach || this.has(item)) continue;
      this.taken.add(item.id);
      this.bursts.push({ item, age: 0 });
      amount += item.value;
    }
    return amount;
  }
}