import { Children, type CSSProperties, type ReactNode } from "react";
import { tileColumns } from "@/lib/tile-grid";

type TileGridProps = {
  /** "ul" and "dl" keep list markup; tiles are the direct children. */
  as?: "div" | "ul" | "ol" | "dl";
  /** The most tiles in a row at each width. */
  phone?: number;
  tablet?: number;
  desktop?: number;
  /** Figures without a box of their own keep one set of columns; boxed tiles stretch to fill the last row. */
  plain?: boolean;
  className?: string;
  "aria-label"?: string;
  children: ReactNode;
};

/** Tiles in even rows whatever their number: see tileColumns. */
export default function TileGrid({ as: Tag = "div", phone = 2, tablet = 3, desktop = 4, plain = false, className = "", children, ...rest }: TileGridProps) {
  const count = Children.toArray(children).length;
  if (count === 0) return null;
  const columns = {
    "--tiles-phone": tileColumns(count, phone),
    "--tiles-tablet": tileColumns(count, tablet),
    "--tiles-desktop": tileColumns(count, desktop),
  } as CSSProperties;
  return <Tag className={`${plain ? "fact-grid" : "tile-grid"} ${className}`} style={columns} {...rest}>{children}</Tag>;
}
