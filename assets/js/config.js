// =============================================================
// Site settings. This is the only file most people will ever need
// to edit.
// =============================================================
window.OBA_CONFIG = {
  // The Apps Script web app (careers backend, owned by sskzmobakazak).
  // This is the deployment ID listed in the backend README. If a new
  // deployment is ever made, paste its /exec URL here, and also into
  // BACKEND_URL in wrangler.jsonc (the Cloudflare copy of the posts).
  API_URL: 'https://script.google.com/macros/s/AKfycbzDEKB1oK4-gK2Mgxwuuh-9HALLsieKQYKzvE8legLUD2iMvsYuZwgEdlPOaCcfFg2f/exec',

  // Where people can ask for help (shown in the footer and on errors).
  HELP_EMAIL: 'sskzmobakazak@gmail.com',

  // Link for people who are not yet life members.
  LIFE_MEMBERSHIP_URL: 'https://pages.razorpay.com/sskzmoba-lifemembership',

  // The copy of the open posts that Cloudflare keeps (a few minutes old at
  // most, much faster than the backend). Set to '' to always ask the backend.
  EDGE_READ_URL: '/api/read',

  // Posts shown before "Show more" (keeps phones fast).
  PAGE_SIZE: 30
};
