// Makes Tailwind's output safe to run inside a shadow root on someone else's page.
//
// 1. rem -> px. rem follows the host page's <html> font size, so a page set to
//    62.5% would shrink pinspec. Everything is converted at 16px per rem.
// 2. @property -> plain declarations. @property is ignored inside shadow roots,
//    so Tailwind's --tw-* variables would lose their initial values (rings,
//    shadows and transforms break). They are non-inheriting, so declaring the
//    initial value on every element is equivalent. The declarations go in the
//    first cascade layer: unlayered, they would beat every utility (which
//    lives in @layer utilities) and reset shadow-*, ring-* and translate-*.

const REM = /(-?\d*\.?\d+)rem\b/g

export default function shadowSafe() {
  return {
    postcssPlugin: 'pinspec-shadow-safe',
    Once(root, { atRule, rule, decl }) {
      const initials = []
      root.walkAtRules('property', (at) => {
        let initial
        let syntax
        at.walkDecls('initial-value', (d) => (initial = d.value))
        at.walkDecls('syntax', (d) => (syntax = d.value))
        // A unitless 0 is fine for a registered <length>, but as a plain declaration it
        // makes calc(2px + var(--tw-ring-offset-width)) invalid, which removed every focus ring.
        if (initial === '0' && /length/.test(syntax ?? '')) initial = '0px'
        if (initial !== undefined) initials.push(decl({ prop: at.params.trim(), value: initial }))
        at.remove()
      })
      if (initials.length) {
        // Tailwind ships its own copy of these initials for browsers without @property, in an
        // @supports block inside @layer properties. It matches Chrome too and comes later, so it
        // would override the corrected values above; ours cover every browser, so drop it.
        root.walkAtRules('supports', (s) => {
          if (s.parent?.type === 'atrule' && s.parent.name === 'layer' && s.parent.params === 'properties') s.remove()
        })
        const r = rule({ selector: ':host, *, ::before, ::after, ::backdrop' })
        r.append(initials)
        root.prepend(atRule({ name: 'layer', params: 'properties', nodes: [r] }))
      }
      root.walkDecls((d) => {
        if (d.value.includes('rem')) {
          d.value = d.value.replace(REM, (_, n) => `${+(parseFloat(n) * 16).toFixed(4)}px`)
        }
      })
      root.walkAtRules('media', (at) => {
        if (at.params.includes('rem')) {
          at.params = at.params.replace(REM, (_, n) => `${parseFloat(n) * 16}px`)
        }
      })
    },
  }
}
shadowSafe.postcss = true
