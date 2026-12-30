# Upstream proposal — prepared draft (do not open until repo is published)

Two-step, issue first, per maintainer discretion (glanceapp has no
CONTRIBUTING.md; `docs/themes.md` currently lists HSL-only snippets).

## Step 1: proposal issue to glanceapp/glance

Title: `docs: external full-CSS themes section in themes.md?`

> Hi — I'd like to propose a small "External full CSS themes" section in
> `docs/themes.md` for third-party `custom-css-file` themes that go beyond
> color presets. I maintain one (Material-style cards for the bookmarks
> widget, tested on Glance v0.8.0 and v0.8.8): <repo link, once published>.
>
> The pack is CSS-only for the theme itself (the optional search/recents
> JS module is separate, clearly labelled optional, and not part of this
> proposal). Happy to shape the entry however you prefer, or drop it if
> themes.md should stay self-contained snippets only.

## Step 2: minimal PR (only on maintainer signal)

`docs/themes.md` only, ~20 lines, no vendored CSS, no JS mentioned as part
of the theme:

```markdown
## External full CSS themes

Third-party themes are not bundled with, endorsed by, or audited by
Glance. Compatibility may break after Glance upgrades; support belongs
to the maintainer of each theme.

### Material cards for bookmarks

[glance-material-cards](https://github.com/MunhozThiago/glance-material-cards/releases/tag/vX.Y.Z)
restyles only the bookmarks widget and consumes your existing colour
preset. Tested with Glance v0.8.0 and v0.8.8.

![Material cards on the bookmarks widget](<screenshot-url>)

\`\`\`yaml
theme:
  custom-css-file: /assets/cards.css
  presets:
    <name>: # your existing HSL values
\`\`\`

Review the stylesheet and pin it to the release above before serving it.
```

Notes for the maintainer (not for the PR text): the HSL preset values that
pair with the screenshots are in `theme-presets.yml` in the pack repo;
`tabs.js` (search/recents/stars) is an optional add-on documented only in
the pack repo, never linked as part of the theme.
