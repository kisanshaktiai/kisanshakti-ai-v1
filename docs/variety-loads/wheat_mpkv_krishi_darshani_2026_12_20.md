# Wheat varieties from MPKV Krishi Darshani 2026

Batch: `wheat_mpkv_krishi_darshani_2026_12_20`
SQL: `supabase/migrations/20261220130000_wheat_varieties_mpkv_krishi_darshani_2026.sql`
Source: Mahatma Phule Krishi Vidyapeeth, Krishi Darshani 2026, wheat chapter, improved varieties table, printed pages 46-47 (PDF pages 65-66). Read from the page images on 2026-12-20.

## What is loaded

Ten varieties, each into master_products, master_product_variety_crops, variety_cultivation_agronomy, variety_source_references, variety_translations (8 languages), and variety_resistance where the table prints a resistance.

| # | Variety | Type as printed | Duration (days) | Yield (q/ha) | Sowing condition as printed | Resistance as printed |
|---|---|---|---|---|---|---|
| 1 | Phule Samadhan (NIAW 1994) | bread wheat | 108-122 | 45-50 | irrigated, timely and late sowing | rust |
| 2 | Phule Anupam (NIAW 3624) | bread wheat | 105-110 | 30-35 (one irrigation) | restricted irrigation, timely sowing | rust |
| 3 | Phule Anurag (NIAW 4028) | bread wheat | 105-110 | 30-35 (one irrigation) | restricted irrigation, timely sowing | leaf blight (karpa) |
| 4 | Phule Satwik (NIAW 3170) | bread wheat | 103-108 | 35-40 (one irrigation) | restricted irrigation, timely sowing | rust |
| 5 | Netravati (NIAW 1415) | bread wheat | 110-120 | 25-30 | restricted irrigation timely sowing, also rainfed sowing | none printed |
| 6 | MACS 6222 | bread wheat | 105-110 | 45-50 | irrigated, timely and late sowing | rust |
| 7 | PDKV Sardar (AKAW 4210-6) | bread wheat | 105-110 | 42-45 | irrigated, timely and late sowing | rust |
| 8 | NIDW 1149 | durum (bansi) | 110-115 | 35-40 | restricted irrigation, timely sowing | rust |
| 9 | MACS Jejuri (MACS 4100) | durum (bansi) | 102-105 | 45-50 | irrigated timely sowing, Maharashtra and Karnataka | leaf rust and stem rust |
| 10 | MACS 2971 | khapli (dicoccum) | 110-115 | 46-50 | irrigated timely sowing | rust |

## Not printed in the source, so left empty

Parentage, release year, variety class, variety-wise seed rate and spacing, resistance scores.

## Points that are not copied word for word

- Yield per acre is the upper printed value divided by 2.471. The printed range is kept in metadata.
- "Rust resistant" is stored as a rust resistance with the type not stated, because the table does not say which rust (except variety 9).
- State: Maharashtra for all ten, because they are in the Maharashtra state university's variety table. Only variety 9 names its states (Maharashtra and Karnataka) in its own row.
- Breeder: not printed in the table. The company is taken from the institute code in the variety's own designation: NIAW and NIDW to MPKV, MACS to Agharkar Research Institute, PDKV / AKAW to PDKV Akola.
- Translations: Hindi and Marathi use the name as printed. Punjabi, Gujarati, Tamil, Telugu and Kannada keep the designation in Latin letters with the crop word in the local script.

## Effect

- These ten appear in the wheat variety list in the farmer app.
- A schedule for one of them gets its expected harvest date from the printed duration.
- Stage cards still follow the common wheat stage table; that is a separate fix.

## Rollback

`UPDATE public.master_products SET status = 'inactive' WHERE metadata->>'load_batch' = 'wheat_mpkv_krishi_darshani_2026_12_20';`
