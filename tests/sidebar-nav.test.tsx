// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SidebarNav } from "@/components/layout/sidebar-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/quotations/9",
}));

describe("SidebarNav", () => {
  it("renders the grouped links", () => {
    render(<SidebarNav />);
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: "Market visits" })).toHaveAttribute("href", "/market-visits");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
  });

  it("marks the current section with aria-current", () => {
    render(<SidebarNav />);
    expect(screen.getByRole("link", { name: "Quotations" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Products" })).not.toHaveAttribute("aria-current");
  });
});
