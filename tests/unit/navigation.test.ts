import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isActivePath } from "@/config/navigation";

const REQUIRED_ROUTES = [
  "/dashboard",
  "/products",
  "/suppliers",
  "/quotations",
  "/comparisons",
  "/market-visits",
  "/price-lists",
  "/purchases",
  "/inventory",
  "/sales",
  "/customers",
  "/expenses",
  "/reports",
  "/settings",
];

describe("navigation config", () => {
  it("links to every required route exactly once", () => {
    const hrefs = NAV_ITEMS.map((item) => item.href).sort();
    expect(hrefs).toEqual([...REQUIRED_ROUTES].sort());
  });

  it("marks the dashboard active only on /dashboard", () => {
    expect(isActivePath("/dashboard", "/dashboard")).toBe(true);
    expect(isActivePath("/products", "/dashboard")).toBe(false);
  });

  it("marks a section active on its own page and sub-pages, but not look-alikes", () => {
    expect(isActivePath("/quotations/12", "/quotations")).toBe(true);
    expect(isActivePath("/quotationsheet", "/quotations")).toBe(false);
  });
});
