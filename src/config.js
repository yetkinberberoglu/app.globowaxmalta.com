// ─────────────────────────────────────────────────────────────────────────────
// GLOBOWAX APP — BUSINESS CONFIG
// ─────────────────────────────────────────────────────────────────────────────
// Edit this file to customize the app for each new customer.
// After editing, run: npm run build
// ─────────────────────────────────────────────────────────────────────────────

const BUSINESS_CONFIG = {

  // ── BUSINESS INFO ──────────────────────────────────────────────────────────
  name:         "Globowax Malta",        // Full business name
  nameShort:    "GLOBOWAX",              // Short name shown in header (all caps)
  nameHighlight:"WAX",                   // Part of short name shown in green
  tagline:      "PREMIUM CAR CARE · MALTA", // Shown under logo
  phone:        "+356 79639313",         // WhatsApp & contact number
  website:      "globowaxmalta.com",     // Website URL (no https://)
  email:        "",                      // Optional email

  // ── LOCATION ───────────────────────────────────────────────────────────────
  address:      "Mercury Tower",         // Main address line
  addressSub:   "Carpark Level B2, Malta", // Sub address line
  city:         "Malta",                 // City

  // ── WHATSAPP MESSAGES ──────────────────────────────────────────────────────
  // {name} = customer first name, {make} = car make, {plate} = plate number, {total} = price
  readyMessage: "Hi {name}! 🚗✨ Your {make} ({plate}) is ready for pickup at {address}. Total: €{total}. See you soon!",
  promoMessage: "Hi {name}! 🚗✨ {businessName} has a special offer just for you! Visit us at {address}. Book now: {phone}",

  // ── BRANDING COLORS ────────────────────────────────────────────────────────
  primaryColor:   "#84cc16",   // Main green color
  primaryDark:    "#5a9e0a",   // Darker green (used in reports/print)
  accentColor:    "#84cc16",   // Accent color

  // ── MANAGER PIN ────────────────────────────────────────────────────────────
  managerPin:   "1234",        // Change this for each customer!

  // ── CURRENCY ───────────────────────────────────────────────────────────────
  currency:     "€",           // Currency symbol

  // ── REPORT FOOTER ──────────────────────────────────────────────────────────
  reportFooter: "Globowax Malta · Mercury Tower Carpark Level B2 · +356 79639313 · globowaxmalta.com",

};

export default BUSINESS_CONFIG;
