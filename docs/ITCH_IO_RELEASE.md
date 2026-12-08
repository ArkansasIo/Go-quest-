# itch.io release

The browser release is packaged as `itch/lanterns-of-aelmoor-web.zip`:

```sh
npm ci
npm run build:itch
```

Upload that ZIP to the itch.io HTML project and mark it as playable in the browser. The
**Validate and package itch.io build** workflow also creates the same package as a downloadable
artifact; publishing remains a manual dashboard upload and does not require Butler
credentials. See [Publishing on itch.io](ITCH_IO.md) for the upload steps and hosted realm
configuration.
