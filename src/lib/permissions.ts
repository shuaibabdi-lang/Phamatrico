/* Every screen is also a permission. The registry drives the sidebar, route guards and the role editor. */

export type Screen = { key: string; label: string; group: string; href: string; icon?: string };

export const GROUPS = [
  "Phamatrico Analysis",
  "Stock & Inventory",
  "Sales",
  "Supplier Purchase",
  "Cashbook Manager",
  "General Ledger Mgr",
  "Admin Mgr",
  "Setups",
] as const;

export const SCREENS: Screen[] = [
  { key: "dash", label: "Dashboard", group: "Phamatrico Analysis", href: "/dashboard" },

  { key: "inv-setup", label: "Inventory Setup", group: "Stock & Inventory", href: "/inventory/items" },
  { key: "inv-journal", label: "Inventory Journal", group: "Stock & Inventory", href: "/inventory/journals" },
  { key: "st-mgr", label: "Stock Take Manager", group: "Stock & Inventory", href: "/inventory/stock-takes" },
  { key: "st-entry", label: "Stock Take Entry", group: "Stock & Inventory", href: "/inventory/stock-entry" },
  { key: "stock-mgr", label: "Stock Manager", group: "Stock & Inventory", href: "/inventory/stock-manager" },
  { key: "price-formula", label: "Price Formula", group: "Stock & Inventory", href: "/inventory/price-formula" },
  { key: "stock-move", label: "Stock Movement", group: "Stock & Inventory", href: "/inventory/movement" },
  { key: "inv-reports", label: "Inventory Reports", group: "Stock & Inventory", href: "/inventory/reports" },

  { key: "s-cust-setup", label: "Customer Acct Setup", group: "Sales", href: "/sales/customers" },
  { key: "s-quotes", label: "Quotations", group: "Sales", href: "/sales/quotations" },
  { key: "s-invoice", label: "Sales Invoice", group: "Sales", href: "/sales/invoices" },
  { key: "s-dnote", label: "Delivery Note", group: "Sales", href: "/sales/delivery-notes" },
  { key: "s-cash-inv", label: "Cash Invoice", group: "Sales", href: "/sales/cash-invoices" },
  { key: "s-credit", label: "Credit Notes", group: "Sales", href: "/sales/credit-notes" },
  { key: "s-journals", label: "Customer Journals", group: "Sales", href: "/sales/journals" },
  { key: "s-ageing", label: "Customer Ageing", group: "Sales", href: "/sales/ageing" },
  { key: "s-statement", label: "Customer Statement", group: "Sales", href: "/sales/statement" },
  { key: "s-reports", label: "Sales Reports", group: "Sales", href: "/sales/reports" },

  { key: "p-supplier-setup", label: "Supplier Account Setup", group: "Supplier Purchase", href: "/purchases/suppliers" },
  { key: "p-supplier-invoices", label: "Supplier Invoices", group: "Supplier Purchase", href: "/purchases/invoices" },
  { key: "p-goods-returned", label: "Goods Returned", group: "Supplier Purchase", href: "/purchases/returns" },
  { key: "p-supplier-journals", label: "Supplier Journals", group: "Supplier Purchase", href: "/purchases/journals" },
  { key: "p-supplier-ageing", label: "Supplier Ageing", group: "Supplier Purchase", href: "/purchases/ageing" },
  { key: "p-supplier-statements", label: "Supplier Statements", group: "Supplier Purchase", href: "/purchases/statement" },
  { key: "p-purchases-reports", label: "Purchases Reports", group: "Supplier Purchase", href: "/purchases/reports" },

  { key: "cb-acc-setup", label: "Cashbook Acc Setup", group: "Cashbook Manager", href: "/cashbook/accounts" },
  { key: "cb-customer-receipts", label: "Customer Receipts", group: "Cashbook Manager", href: "/cashbook/receipts" },
  { key: "cb-supplier-payments", label: "Supplier Payments", group: "Cashbook Manager", href: "/cashbook/payments" },

  { key: "gl-exp-setup", label: "Expense Account Setup", group: "General Ledger Mgr", href: "/ledger/expense-accounts" },
  { key: "gl-expenses", label: "Expenses", group: "General Ledger Mgr", href: "/ledger/expenses" },

  { key: "sec-users", label: "Users & Roles", group: "Admin Mgr", href: "/admin/users" },
  { key: "sec-clear", label: "Clear Posted Records", group: "Admin Mgr", href: "/admin/clear" },

  { key: "co-details", label: "Company Details", group: "Setups", href: "/settings/company" },
  { key: "co-invoice", label: "Invoice Appearance", group: "Setups", href: "/settings/invoice" },
  { key: "co-reps", label: "Sales Representatives", group: "Setups", href: "/settings/reps" },
];

export const ACTION_PERMISSIONS = [{ key: "perm-sell-below-min", label: "Sell below minimum price" }];

export const ALL_KEYS = [...SCREENS.map((s) => s.key), ...ACTION_PERMISSIONS.map((p) => p.key)];

export const DEFAULT_ROLES: { name: string; isAdmin: boolean; permissions: string[] }[] = [
  { name: "Administrator", isAdmin: true, permissions: [] },
  {
    name: "Accountant",
    isAdmin: false,
    permissions: [
      "dash", "inv-reports", "s-cust-setup", "s-invoice", "s-cash-inv", "s-credit", "s-journals", "s-ageing",
      "s-statement", "s-reports", "p-supplier-setup", "p-supplier-invoices", "p-goods-returned",
      "p-supplier-journals", "p-supplier-ageing", "p-supplier-statements", "p-purchases-reports",
      "cb-acc-setup", "cb-customer-receipts", "cb-supplier-payments",
    ],
  },
  {
    name: "Sales",
    isAdmin: false,
    permissions: ["dash", "s-cust-setup", "s-quotes", "s-invoice", "s-dnote", "s-cash-inv", "s-credit", "s-ageing", "s-statement"],
  },
  {
    name: "Stores",
    isAdmin: false,
    permissions: [
      "dash", "inv-setup", "inv-journal", "st-mgr", "st-entry", "stock-mgr", "price-formula", "stock-move",
      "inv-reports", "p-supplier-invoices", "p-goods-returned",
    ],
  },
];

export function screenFor(key: string) {
  return SCREENS.find((s) => s.key === key);
}

/* Longest matching href wins, so /inventory/stock-takes/entry maps to st-entry. */
export function screenForPath(path: string) {
  let best: Screen | undefined;
  for (const s of SCREENS) {
    if ((path === s.href || path.startsWith(s.href + "/")) && (!best || s.href.length > best.href.length)) best = s;
  }
  return best;
}
