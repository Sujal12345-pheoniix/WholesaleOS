export type NavItem = {
  label: string;
  href: string;
  /** Two-letter mark shown in place of an icon-free sidebar link. */
  short: string;
};

export type NavGroup = {
  title: string;
  items: readonly NavItem[];
};

/** Single source of truth for the navigation. Grouped in the order the business works. */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/dashboard", short: "DB" }],
  },
  {
    title: "Procurement",
    items: [
      { label: "Products", href: "/products", short: "PR" },
      { label: "Suppliers", href: "/suppliers", short: "SU" },
      { label: "Price lists", href: "/price-lists", short: "PL" },
      { label: "Quotations", href: "/quotations", short: "QT" },
      { label: "Comparisons", href: "/comparisons", short: "CM" },
      { label: "Market visits", href: "/market-visits", short: "MV" },
      { label: "Purchases", href: "/purchases", short: "PO" },
    ],
  },
  {
    title: "Stock and sales",
    items: [
      { label: "Inventory", href: "/inventory", short: "IN" },
      { label: "Sales", href: "/sales", short: "SA" },
      { label: "Customers", href: "/customers", short: "CU" },
      { label: "Expenses", href: "/expenses", short: "EX" },
    ],
  },
  {
    title: "Insights",
    items: [{ label: "Reports", href: "/reports", short: "RP" }],
  },
  {
    title: "System",
    items: [{ label: "Settings", href: "/settings", short: "ST" }],
  },
];

export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** True when `pathname` is the item's page or one of its sub-pages. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}
