// Shared Delivery Auto-Approval constants used by both Server and Client

export const DELIVERY_COMPANIES = [
  'Swiggy',
  'Zomato',
  'Amazon',
  'Flipkart',
  'Blinkit',
  'Zepto',
  'BigBasket',
  'Other',
];

// Auto-approval rules cannot be created for "Other"
export const AUTO_APPROVE_RULE_COMPANIES = DELIVERY_COMPANIES.filter(
  (company) => company !== 'Other'
);

export const DELIVERY_RULE_DURATIONS = [1, 3, 6, 12, 24];
export const DEFAULT_DELIVERY_RULE_HOURS = 3;
export const MAX_ACTIVE_DELIVERY_RULES_PER_FLAT = 10;
