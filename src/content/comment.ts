// The designer's comment as the handoff image prints it.

/** Light, non-AI cleanup of a typed or dictated comment. */
export function tidy(comment: string) {
  const t = comment.trim().replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')
  // A comment that starts with a URL, a path or code keeps its case: "https://…", "--gap", "npm run".
  const first = t.split(/\s/, 1)[0]
  if (/[:/.\\_-]|[a-z][A-Z]/.test(first) || first.startsWith('--')) return t
  return t.charAt(0).toUpperCase() + t.slice(1)
}
