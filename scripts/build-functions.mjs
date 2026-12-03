// Bundles each Supabase function into one file you can paste into the dashboard editor or deploy with the CLI.
import { build } from 'esbuild';
for (const fn of ['api', 'steam-login']) {
  await build({
    entryPoints: [`supabase/functions/${fn}/entry.ts`], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
    outfile: `supabase/functions/${fn}/index.ts`, external: ['npm:*'], minify: false, legalComments: 'none',
    banner: { js: `// GENERATED from entry.ts by scripts/build-functions.mjs — do not edit by hand\n// @ts-nocheck` },
    loader: { '.json': 'json' }, logLevel: 'warning',
  });
  console.log('built', fn);
}
