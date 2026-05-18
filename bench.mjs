import { bench, group, run, summary } from 'mitata'

import { toMdast, toMdastJson } from '@inkdropapp/markdown-rs-node'
import { markdownToMdast } from 'satteri'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfm } from 'micromark-extension-gfm'
import { gfmFromMarkdown } from 'mdast-util-gfm'

import { small, medium, large } from './fixtures.mjs'

// JS reference (what `remark-parse` uses under the hood — micromark +
// mdast-util-from-markdown). This is the parser Inkdrop ships with today.
const jsGfmOptions = {
  extensions: [gfm()],
  mdastExtensions: [gfmFromMarkdown()],
}

const cases = [
  { name: 'small  (~0.5 KB)', input: small },
  { name: 'medium (~6   KB)', input: medium },
  { name: 'large  (~60  KB)', input: large },
]

// satteri defaults: gfm + frontmatter + math + heading-attributes ON.
// markdown-rs-node defaults: CommonMark only.
// We pin both sides per group so the comparison is apples-to-apples.

const commonmarkFeatures = {
  gfm: false,
  frontmatter: false,
  math: false,
  headingAttributes: false,
}

const gfmFeatures = {
  gfm: true,
  frontmatter: false,
  math: false,
  headingAttributes: false,
}

// Force full materialization. satteri's `markdownToMdast` returns a tree whose
// fields are lazy getters backed by a Rust handle — per-node properties are
// only computed on access. `markdown-rs-node` materializes everything upfront
// (Rust → JSON string → JSON.parse). Walking the tree (here via JSON.stringify)
// is the apples-to-apples way to compare end-to-end cost.
const walk = (tree) => JSON.stringify(tree)

for (const { name, input } of cases) {
  group(`Parse, CommonMark — ${name} (${input.length.toLocaleString()} chars)`, () => {
    summary(() => {
      bench('js       fromMarkdown', () => fromMarkdown(input))
      bench('markdown-rs-node  toMdast', () => toMdast(input))
      bench('markdown-rs-node  toMdastJson', () => toMdastJson(input))
      bench('satteri           markdownToMdast (lazy tree)', () =>
        markdownToMdast(input, { features: commonmarkFeatures }),
      )
    })
  })

  group(`Parse + walk, CommonMark — ${name} (${input.length.toLocaleString()} chars)`, () => {
    summary(() => {
      bench('js       fromMarkdown                 + JSON.stringify', () =>
        walk(fromMarkdown(input)),
      )
      bench('markdown-rs-node  toMdast        + JSON.stringify', () =>
        walk(toMdast(input)),
      )
      bench('satteri           markdownToMdast + JSON.stringify', () =>
        walk(markdownToMdast(input, { features: commonmarkFeatures })),
      )
    })
  })

  group(`Parse, GFM         — ${name} (${input.length.toLocaleString()} chars)`, () => {
    summary(() => {
      bench('js       fromMarkdown(+gfm)', () =>
        fromMarkdown(input, jsGfmOptions),
      )
      bench('markdown-rs-node  toMdast({gfm:true})', () =>
        toMdast(input, { gfm: true }),
      )
      bench('markdown-rs-node  toMdastJson({gfm:true})', () =>
        toMdastJson(input, { gfm: true }),
      )
      bench('satteri           markdownToMdast({gfm:true}) (lazy)', () =>
        markdownToMdast(input, { features: gfmFeatures }),
      )
    })
  })

  group(`Parse + walk, GFM   — ${name} (${input.length.toLocaleString()} chars)`, () => {
    summary(() => {
      bench('js       fromMarkdown(+gfm)                      + JSON.stringify', () =>
        walk(fromMarkdown(input, jsGfmOptions)),
      )
      bench('markdown-rs-node  toMdast({gfm:true})        + JSON.stringify', () =>
        walk(toMdast(input, { gfm: true })),
      )
      bench('satteri           markdownToMdast({gfm:true}) + JSON.stringify', () =>
        walk(markdownToMdast(input, { features: gfmFeatures })),
      )
    })
  })
}

await run()
