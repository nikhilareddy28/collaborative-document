const slugify = require("slugify");

function normalizeAuthor(author) {
  if (!author) {
    return { id: null, name: "Unknown", email: null };
  }

  if (typeof author === "string") {
    return { id: null, name: author, email: null };
  }

  return {
    id: author.id ?? null,
    name: author.name ?? "Unknown",
    email: author.email ?? null
  };
}

function makeSlug(title) {
  return slugify(title, {
    lower: true,
    strict: true,
    trim: true
  });
}

function estimateWordCount(content) {
  if (!content || !content.trim()) {
    return 0;
  }
  return content.trim().split(/\s+/).length;
}

function summarizeDiff(oldContent, newContent) {
  const oldWords = estimateWordCount(oldContent);
  const newWords = estimateWordCount(newContent);

  if (oldContent === newContent) {
    return "No content changes";
  }

  if (newWords > oldWords) {
    return `Content expanded by ${newWords - oldWords} words`;
  }

  if (oldWords > newWords) {
    return `Content reduced by ${oldWords - newWords} words`;
  }

  return "Content modified";
}

module.exports = {
  normalizeAuthor,
  makeSlug,
  estimateWordCount,
  summarizeDiff
};