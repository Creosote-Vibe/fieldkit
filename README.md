# Fieldkit

An offline, install-to-homescreen web app (PWA) for California biological field surveys:
vegetation communities with nested species lists, special-status / nest / wildlife observations
with geotagged photos, and point-intercept transects. Species matching, special-status flagging,
and location-based ranking all work offline.

All observations stay on your device (IndexedDB) and leave only via a user-initiated export
(CSV + KML + GeoJSON + photos, zipped to the share sheet). Nothing is uploaded.

## Develop

```
npm install
npm run dev      # local dev server
npm run build    # production build to dist/
```

Set `VITE_BASE=/<repo>/` when building for a GitHub Pages project site.

## Bundled data + attribution

The offline species database is built from public-domain / CC0 / CC-BY sources only:

- Plant names: **USDA PLANTS Database** (public domain).
- Animal names: **GBIF Backbone Taxonomy** (CC-BY 4.0).
- Special-status flags: **CDFW / CNDDB** Special Animals & Special Vascular Plants Lists (public).
- Vegetation communities: **CDFW California Natural Community List** (VegCAMP, public).
- Location ranking: **GBIF.org** occurrence data (CC0 + CC-BY).
- County boundaries: **US Census** cartographic boundaries (public domain).

Online species lookups use the **iNaturalist** API. Field identifications are provisional and
should be reconciled to the appropriate floristic authority before use in a report.
