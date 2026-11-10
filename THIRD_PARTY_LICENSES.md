# Third-party licenses

Korean Universities self-hosts these free-licensed assets. Nothing here is loaded from a CDN at runtime.

## Phosphor Icons (Bold)

- Project: [Phosphor Icons](https://phosphoricons.com/) · [`phosphor-icons/core`](https://github.com/phosphor-icons/core)
- Version used to build the sprite: 2.1.1
- License: MIT (see `licenses/PHOSPHOR-MIT.txt`)
- How we use them: a local SVG symbol sprite at `public/icons.svg` (`#i-*`), tinted with `currentColor` and the app’s design tokens. Used for UI icons in the Telegram mini app (20px / 24px).
- Copyright: Phosphor Icons

## Microsoft Fluent Emoji (3D)

- Project: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji)
- License: MIT (see `licenses/FLUENT-EMOJI-MIT.txt`)
- How we use them: a small, self-hosted set of official 3D PNG artwork in `public/img/fluent/` for illustrative spots (empty states, the university picker header, invite cards, privacy). The same art is converted to 512×512 WebP in `public/stickers/` for a branded Telegram sticker set. We do not use Fragment custom emoji.
- Copyright: Microsoft Corporation

The MIT License texts in `licenses/` are copied from the upstream repositories and apply to those files only. The rest of this app remains under its own terms.
