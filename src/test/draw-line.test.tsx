import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DrawLine from "@/components/ui/DrawLine";

describe("DrawLine", () => {
  it.each([false, true])("never dashes the stroke, which leaves gaps in a stretched chart (scrub: %s)", (scrub) => {
    const { container } = render(<DrawLine values={[1, 3, 2, 5]} label="Test line" scrub={scrub} />);
    const line = container.querySelector('path[fill="none"]')!;
    expect(line.getAttribute("vector-effect")).toBe("non-scaling-stroke");
    expect(line.getAttribute("pathLength")).toBeNull();
    expect(line.getAttribute("stroke-dasharray")).toBeNull();
    expect((line as SVGPathElement).style.strokeDasharray).toBe("");
  });
});
