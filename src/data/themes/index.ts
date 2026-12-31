import { DATA_CENTRES } from "./data-centres";
import { DEFENCE } from "./defence";
import { ELECTRIC_VEHICLES } from "./electric-vehicles";
import { ELECTRONICS } from "./electronics";
import { POWER_GRID } from "./power-grid";
import { RAILWAYS } from "./railways";
import { SOLAR } from "./solar";
import type { Theme } from "./types";

export type { OfficialFigure, Placement, Proof, Theme, ThemeLinks, ThemeStep } from "./types";

export const THEMES: readonly Theme[] = [DATA_CENTRES, DEFENCE, RAILWAYS, SOLAR, POWER_GRID, ELECTRONICS, ELECTRIC_VEHICLES];
export const themeBySlug = (slug: string | undefined): Theme | null => THEMES.find((t) => t.slug === slug) ?? null;
export const themePath = (slug: string): string => `/themes/${slug}`;
