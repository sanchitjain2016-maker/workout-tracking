# Repform

Repform is a responsive strength-training log with a Toji Fushiguro (Male) preset and a Maki Zenin (Female) preset. The selected character and weight unit are saved per workspace on the device.

## Run locally

```sh
npm ci
npm run dev
```

Guest mode works immediately and saves training data to this browser. To enable email accounts and cross-device sync:

1. Create a Supabase project. Apply [`supabase/schema.sql`](supabase/schema.sql) using its SQL editor.
2. In Authentication, enable email sign-up. Set the site URL to the production URL and allow its redirect paths including query parameters. For local development also add `http://localhost:5173/**`. Use a custom SMTP provider when sending confirmation and password-reset messages to app users.
3. Copy `.env.example` to `.env.local`, then fill in the Supabase project URL and **publishable** key. For Vercel, add the same two environment variables to the project before building. Never use the Supabase service-role key in this frontend.
4. Import this GitHub repository in Vercel and use the Vite preset. Vercel will build the app with `npm ci` and `npm run build` using the included configuration.

Supabase verifies email accounts, stores training data, and restricts record access to the authenticated owner using row-level security. Users can add several signed-in accounts on one device and switch between their own training records. Guest data stays in the guest workspace.

## Import a program

Paste the plan or choose a TXT, Markdown, JSON, DOCX, or text-based PDF file. Repform extracts strength exercises with set and rep targets and asks you to confirm the preview. The import dialog includes a copyable prompt for formatting an existing ChatGPT plan. For example:

```markdown
# Strength block
## Day 1: Upper body
- Barbell bench press — 3 × 6–8
- Lat pulldown — 3 × 8–12
```

The equivalent JSON uses `{"name":"Strength block","days":[{"name":"Upper body","exercises":[{"name":"Barbell bench press","sets":3,"reps":"6–8"}]}]}`.

## Artwork

Character artwork is loaded from the linked [Toji Pinterest pin](https://in.pinterest.com/pin/948992952730454575/) and [Maki Pinterest pin](https://www.pinterest.com/pin/maki-zenin--698339485991415579/). The background gym photo was generated with ImageGen using this prompt:

> Create a photorealistic editorial website banner for an independent strength training journal. Wide horizontal 3:1 composition, low-angle close-up of a loaded steel barbell with big unbranded black iron plates on the right third of the frame in an empty powerlifting gym. Chalk dust in side light, crisp coarse rubber floor and worn cast iron texture, cool charcoal-olive shadows, subtle gray green rim lighting. Keep the left half naturally dark and very simple as negative space for UI copy that will be added later. Monochrome cinematic still, realistic professional sports equipment photograph, premium and understated. No people, no letters, no logos, no graphic elements.
