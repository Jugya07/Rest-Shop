// Turn a human name into a URL-friendly slug: lowercase, non-alphanumerics
// collapsed to single hyphens, no leading/trailing hyphens.
function slugify(value) {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

module.exports = slugify;
