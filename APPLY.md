# 3D chart page: how to add it

From your project folder (`~/Desktop/vedic-reader`):

```
git add -A && git commit -m "Save before 3D chart"      # skip if nothing is uncommitted
unzip -o ~/Downloads/chart3d-files.zip
npm install three@0.160.0
node apply/apply-3d.mjs
npm run build
```

`apply-3d.mjs` makes the small edits to files you already have (the home page, My readings, the funnel table, the sitemap,
the footer and the stylesheet). It never overwrites a whole file, skips edits that are already in place, and stops with a
PROBLEM line instead of guessing if one of your files looks different from mine. If you see PROBLEM lines, send them to me.

Then try it locally with `npm run dev`:
- open http://localhost:3000/chart-3d (an example chart)
- calculate a chart on the home page and choose "View in 3D"
- open My readings and choose "View in 3D" on a saved reading

When it looks right:

```
rm -r apply APPLY.md
git add -A && git commit -m "Add 3D chart page" && git push
```

New files: lib/chart3d.js, lib/chart3d-example.js, lib/open3d.js, components/Chart3D.js, app/chart-3d/layout.js, app/chart-3d/page.js.
New dependency: three@0.160.0 (loaded only on /chart-3d).
