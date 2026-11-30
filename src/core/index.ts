// Public API.
import { buildCards } from './card.ts';
import { normalizeConfig, type CardConfig } from './config.ts';
import { findLaser, findMachine, MACHINES } from './machines.ts';
import { cardToSvg, type SvgOptions } from './svg.ts';
import type { Card } from './types.ts';
import { cardToXcs, xcsString, type XcsOptions } from './xcs.ts';

export * from './config.ts';
export * from './machines.ts';
export * from './ranges.ts';
export type * from './types.ts';
export { buildCard, buildCards, packPanels } from './card.ts';
export { cardToSvg } from './svg.ts';
export { cardToXcs, xcsString } from './xcs.ts';

export interface GeneratedPage {
  card: Card;
  /** The .xcs document (JSON object). */
  xcs: Record<string, unknown>;
  /** The .xcs file contents. */
  xcsText: string;
}

export interface Generated {
  config: CardConfig;
  /** One entry per card; more than one when the card is split to fit the work area. */
  pages: GeneratedPage[];
  warnings: string[];
}

export function generate(input: Partial<CardConfig>, xcsOpts: Partial<XcsOptions> = {}): Generated {
  const config = normalizeConfig(input);
  const cards = buildCards(config);
  const machine = findMachine(config.machine.id, config.machine.custom) ?? MACHINES[0];
  const laser = findLaser(machine, config.machine.laser);
  const pages = cards.map((card) => {
    const xcs = cardToXcs(card, { machine, laser, thickness: config.material.thickness, ...xcsOpts });
    return { card, xcs, xcsText: xcsString(xcs) };
  });
  return { config, pages, warnings: cards[0].warnings };
}

export const generateSvg = (input: Partial<CardConfig>, opts?: SvgOptions): string[] =>
  buildCards(input).map((c) => cardToSvg(c, opts));
