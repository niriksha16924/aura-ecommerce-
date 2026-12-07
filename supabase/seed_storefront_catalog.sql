-- ============================================================================
-- AURA STOREFRONT CATALOG EXPANSION SEED
-- Seeds 10 rich categories (12 total), 22 complete products (25 total) with
-- attributes, filterable variants, inventory, local images, and 2 banners.
-- Safe & idempotent: preserves existing records and can be re-run cleanly.
-- Execute in Supabase Dashboard -> SQL Editor -> New Query.
-- ============================================================================

-- 1) Ensure standard variant option types exist
INSERT INTO public.product_option_types (code, name, display_order)
VALUES
  ('size', 'Size', 1),
  ('color', 'Color', 2),
  ('material', 'Material', 3),
  ('style', 'Style', 4)
ON CONFLICT (code) DO NOTHING;

-- 2) Categories (10 curated categories; preserves existing slugs cleanly)
INSERT INTO public.categories (name, slug, description, image_path, display_order, is_active)
VALUES
  (
    'Ceramic Decorative Vases',
    'ceramic-decorative-vases',
    'Hand-thrown ceramic, fluted stoneware, and sculptural arch vases for consoles and dining tables.',
    '/images/catalog/campaign-ceramics.jpg',
    1,
    true
  ),
  (
    'Sculptural Planters',
    'sculptural-planters',
    'Carved sandstone and matte ceramic indoor planters crafted for greenery and quiet corners.',
    '/images/catalog/sandstone-planter.jpg',
    2,
    true
  ),
  (
    'Tabletop & Trays',
    'tabletop-accents',
    'Artisan mango wood, honed marble trays, and stone catchalls for coffee tables and serving.',
    '/images/catalog/wood-marble-tray.jpg',
    3,
    true
  ),
  (
    'Ambient Lighting',
    'ambient-lighting',
    'Warm architectural floor lamps, rice-paper pendants, and soft diffused lighting accents.',
    '/images/catalog/slatted-floor-lamp.jpg',
    4,
    true
  ),
  (
    'Cushions & Throws',
    'cushions-throws',
    'Stonewashed Belgian linen cushions and tactile cable-knit throws for calm living room layering.',
    '/images/catalog/linen-cushions.jpg',
    5,
    true
  ),
  (
    'Console Styling Sets',
    'console-decor-sets',
    'Curated travertine and linen styling sets designed to anchor entryway consoles and shelves.',
    '/images/catalog/travertine-console-set.jpg',
    6,
    true
  ),
  (
    'Wall Mirrors & Art',
    'wall-mirrors-art',
    'Statement sunburst mirrors and framed architectural accents to reflect natural light.',
    '/images/catalog/sunburst-wall-mirror.jpg',
    7,
    true
  ),
  (
    'Earthenware & Terracotta Pots',
    'earthenware-pots',
    'Traditional wheel-thrown terracotta handi pots and raw clay vessels fired in small batches.',
    '/images/catalog/terracotta-handi-pots.jpg',
    8,
    true
  ),
  (
    'Wooden Bowls & Objects',
    'wooden-tableware',
    'Hand-turned teakwood bowls, pedestal cups, and tactile organic wooden objects.',
    '/images/catalog/turned-teak-bowls.jpg',
    9,
    true
  ),
  (
    'Digital Styling Guides',
    'digital-styling-guides',
    'Downloadable room moodboards, color palettes, and interior vignette blueprints.',
    '/images/catalog/digital-lookbook.jpg',
    10,
    true
  )
ON CONFLICT (slug) DO UPDATE SET
  description = COALESCE(NULLIF(public.categories.description, ''), EXCLUDED.description),
  image_path = COALESCE(NULLIF(public.categories.image_path, ''), EXCLUDED.image_path),
  display_order = EXCLUDED.display_order,
  is_active = true;

-- 3) Data-driven upsert for 22 products, attributes, images, variants & stock
DO $$
DECLARE
  v_size_id uuid;
  v_color_id uuid;
  v_material_id uuid;
  v_style_id uuid;

  v_catalog jsonb := $JSON$
  [
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Terracotta Arch Ceramic Vase",
      "slug": "terracotta-arch-ceramic-vase",
      "sku": "AURA-VASE-101",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 189900,
      "selling_price_paise": 149900,
      "short_description": "Sculptural matte terracotta arch silhouette with a waterproof glazed interior.",
      "description": "Hand-cast in warm natural terracotta clay, the Terracotta Arch Ceramic Vase balances architectural curves with an earthy, tactile matte finish. Designed to stand gracefully solo on open shelving or hold delicate dried stems.",
      "attributes": [
        {"k": "Dimensions", "v": "18 x 15 x 6 cm"},
        {"k": "Finish", "v": "Unglazed Matte Terracotta"},
        {"k": "Interior", "v": "Watertight Clear Glaze"},
        {"k": "Origin", "v": "Handcrafted in India"},
        {"k": "Care Instructions", "v": "Wipe gently with a dry or damp soft cloth"}
      ],
      "images": [
        {"path": "/images/catalog/terracotta-arch-vase.jpg", "alt": "Terracotta Arch Ceramic Vase on travertine plinth"},
        {"path": "/images/catalog/campaign-ceramics.jpg", "alt": "Terracotta Arch Vase styled beside stoneware vessels"}
      ],
      "variants": [
        {"sku": "AURA-VASE-101-SM", "size": "Small (18 cm)", "color": "Warm Terracotta", "material": "Matte Ceramic", "style": "Japandi", "mrp": 189900, "price": 149900, "qty": 18},
        {"sku": "AURA-VASE-101-MD", "size": "Medium (25 cm)", "color": "Burnt Sienna", "material": "Matte Ceramic", "style": "Japandi", "mrp": 219900, "price": 179900, "qty": 12}
      ]
    },
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Speckled Cream Fluted Stoneware Vase",
      "slug": "speckled-cream-fluted-stoneware-vase",
      "sku": "AURA-VASE-102",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 219900,
      "selling_price_paise": 169900,
      "short_description": "Vertical ribbed stoneware vase finished in a warm speckled oatmeal glaze.",
      "description": "Wheel-thrown and hand-fluted for subtle vertical shadow play, our Speckled Cream Fluted Stoneware Vase brings calm Nordic warmth to dining tables, bedside nightstands, and entryway consoles.",
      "attributes": [
        {"k": "Dimensions", "v": "25 x 13 cm"},
        {"k": "Material", "v": "High-Fired Speckled Stoneware"},
        {"k": "Surface", "v": "Vertical Hand-Carved Fluting"},
        {"k": "Weight", "v": "1.1 kg"},
        {"k": "Care Instructions", "v": "Hand wash with mild soap and soft sponge"}
      ],
      "images": [
        {"path": "/images/catalog/cream-fluted-vase.jpg", "alt": "Speckled Cream Fluted Stoneware Vase"},
        {"path": "/images/catalog/campaign-ceramics.jpg", "alt": "Fluted vase grouped with ceramic collection"}
      ],
      "variants": [
        {"sku": "AURA-VASE-102-MD", "size": "Medium (25 cm)", "color": "Speckled Cream", "material": "High-Fired Stoneware", "style": "Nordic Minimal", "mrp": 219900, "price": 169900, "qty": 16},
        {"sku": "AURA-VASE-102-LG", "size": "Tall (32 cm)", "color": "Warm Ivory", "material": "High-Fired Stoneware", "style": "Nordic Minimal", "mrp": 259900, "price": 209900, "qty": 10}
      ]
    },
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Burgundy Ribbed Amphora Vase",
      "slug": "burgundy-ribbed-amphora-vase",
      "sku": "AURA-VASE-103",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 249900,
      "selling_price_paise": 199900,
      "short_description": "Signature AURA wine-burgundy ceramic amphora with twin sculpted handles.",
      "description": "Finished in our signature satin wine-burgundy glaze, this modern amphora marries classical twin-handle proportions with crisp horizontal ribbing for an unmistakable editorial focal point.",
      "attributes": [
        {"k": "Dimensions", "v": "26 x 16 cm"},
        {"k": "Glaze", "v": "Satin Deep Wine Burgundy"},
        {"k": "Design", "v": "Twin-Handle Ribbed Amphora"},
        {"k": "Care Instructions", "v": "Wipe with soft dry microfiber cloth"}
      ],
      "images": [
        {"path": "/images/catalog/burgundy-amphora-vase.jpg", "alt": "Burgundy Ribbed Amphora Vase"},
        {"path": "/images/catalog/campaign-ceramics.jpg", "alt": "Burgundy Amphora styled in studio trio"}
      ],
      "variants": [
        {"sku": "AURA-VASE-103-MD", "size": "Medium (25 cm)", "color": "Deep Burgundy", "material": "Glazed Ceramic", "style": "Editorial Modern", "mrp": 249900, "price": 199900, "qty": 14}
      ]
    },
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Kintsugi Rim Charcoal Stoneware Vessel",
      "slug": "kintsugi-rim-charcoal-stoneware-vessel",
      "sku": "AURA-VASE-104",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 279900,
      "selling_price_paise": 219900,
      "short_description": "Two-tone raw sand and charcoal stoneware vessel accented with a gold-toned rim.",
      "description": "Inspired by the Japanese art of Kintsugi, this wheel-thrown vessel pairs raw grogged clay below with matte charcoal stoneware above, crowned by a delicate metallic gold rim accent.",
      "attributes": [
        {"k": "Dimensions", "v": "22 x 16 cm"},
        {"k": "Material", "v": "Two-Tone Grogged Stoneware"},
        {"k": "Detail", "v": "Hand-painted Gold Kintsugi Accent"},
        {"k": "Weight", "v": "1.35 kg"}
      ],
      "images": [
        {"path": "/images/catalog/kintsugi-vessel.jpg", "alt": "Kintsugi Rim Charcoal Stoneware Vessel on travertine"}
      ],
      "variants": [
        {"sku": "AURA-VASE-104-CH", "size": "Medium (25 cm)", "color": "Charcoal & Sand", "material": "High-Fired Stoneware", "style": "Wabi-Sabi", "mrp": 279900, "price": 219900, "qty": 11}
      ]
    },
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Sculpted Ivory Vase Duo with Olive Stems",
      "slug": "sculpted-ivory-vase-duo-olive-stems",
      "sku": "AURA-VASE-105",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 319900,
      "selling_price_paise": 249900,
      "short_description": "Organic asymmetrical twin ceramic vessels complete with lifelike dried olive branches.",
      "description": "Curated as an effortless console pairing, this matte bisque ceramic duo features softly contoured silhouettes paired with natural-look olive foliage for serene shadow play in sunlit rooms.",
      "attributes": [
        {"k": "Dimensions", "v": "28 cm & 19 cm Vessel Heights"},
        {"k": "Set Includes", "v": "2 Ceramic Vases + Olive Stem Bundle"},
        {"k": "Finish", "v": "Chalky Sand Bisque"}
      ],
      "images": [
        {"path": "/images/catalog/olive-branch-vases.jpg", "alt": "Sculpted Ivory Vase Duo with Olive Stems"},
        {"path": "/images/catalog/hero-editorial.jpg", "alt": "Sculpted Ivory Vase Duo styled on oak console"}
      ],
      "variants": [
        {"sku": "AURA-VASE-105-SET", "size": "Set of 2", "color": "Warm Ivory", "material": "Matte Ceramic", "style": "Editorial Modern", "mrp": 319900, "price": 249900, "qty": 15}
      ]
    },
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Matte Espresso Pebble Ceramic Vase",
      "slug": "matte-espresso-pebble-ceramic-vase",
      "sku": "AURA-VASE-106",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 159900,
      "selling_price_paise": 124900,
      "short_description": "Low-profile velvety espresso stoneware orb vase ideal for dining centerpieces.",
      "description": "Hand-burnished to a silky matte obsidian-espresso finish, this low pebble silhouette keeps sightlines clear across dining and coffee tables while framing fresh blooms or dried stems.",
      "attributes": [
        {"k": "Dimensions", "v": "15 x 19 cm"},
        {"k": "Material", "v": "Velvet-Matte Stoneware"},
        {"k": "Watertight", "v": "Yes — glazed interior"},
        {"k": "Weight", "v": "0.95 kg"}
      ],
      "images": [
        {"path": "/images/catalog/espresso-pebble-vase.jpg", "alt": "Matte Espresso Pebble Ceramic Vase with fresh florals"}
      ],
      "variants": [
        {"sku": "AURA-VASE-106-SM", "size": "Small (18 cm)", "color": "Espresso Charcoal", "material": "Matte Ceramic", "style": "Japandi", "mrp": 159900, "price": 124900, "qty": 19}
      ]
    },
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Speckled Slate Studio Bud Vase",
      "slug": "speckled-slate-studio-bud-vase",
      "sku": "AURA-VASE-107",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 139900,
      "selling_price_paise": 109900,
      "short_description": "Bottle-neck stoneware single-stem vase with mineral iron-spot glaze.",
      "description": "Thrown with a tapered collar that naturally supports a single long-stemmed flower or eucalyptus branch. Fired in a reduction kiln to bring out organic grey-blue mineral speckles.",
      "attributes": [
        {"k": "Dimensions", "v": "21 x 12 cm"},
        {"k": "Glaze", "v": "Iron-Speckled Slate Ash"},
        {"k": "Opening", "v": "3.2 cm Narrow Neck"},
        {"k": "Care Instructions", "v": "Rinse with warm water"}
      ],
      "images": [
        {"path": "/images/catalog/speckled-slate-bottle-vase.jpg", "alt": "Speckled Slate Studio Bud Vase on walnut surface"}
      ],
      "variants": [
        {"sku": "AURA-VASE-107-MD", "size": "Small (18 cm)", "color": "Slate Blue-Grey", "material": "High-Fired Stoneware", "style": "Wabi-Sabi", "mrp": 139900, "price": 109900, "qty": 22}
      ]
    },
    {
      "category_slug": "ceramic-decorative-vases",
      "name": "Porcelain Architectural Vase Trio",
      "slug": "porcelain-architectural-vase-trio",
      "sku": "AURA-VASE-108",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 359900,
      "selling_price_paise": 279900,
      "short_description": "Set of three dipped porcelain vessels in glossy white, celadon sage, and raw bisque.",
      "description": "A gallery-ready collection featuring a curved teardrop bud vase, a crisp rectangular plinth vase, and a tall celadon cylinder—each finished with an unglazed raw porcelain foot.",
      "attributes": [
        {"k": "Set Includes", "v": "3 Complementary Porcelain Vases"},
        {"k": "Heights", "v": "16 cm, 24 cm & 27 cm"},
        {"k": "Finish", "v": "Two-Tone Glossy Glaze & Raw Bisque"}
      ],
      "images": [
        {"path": "/images/catalog/porcelain-vase-trio.jpg", "alt": "Porcelain Architectural Vase Trio on reclaimed wood"}
      ],
      "variants": [
        {"sku": "AURA-VASE-108-TRIO", "size": "Set of 3", "color": "Ivory & Celadon", "material": "Glazed Ceramic", "style": "Editorial Modern", "mrp": 359900, "price": 279900, "qty": 10}
      ]
    },
    {
      "category_slug": "sculptural-planters",
      "name": "Fluted Sandstone Pedestal Planter",
      "slug": "fluted-sandstone-pedestal-planter",
      "sku": "AURA-PLNT-201",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 239900,
      "selling_price_paise": 189900,
      "short_description": "Architectural raw sandstone indoor planter with subtle vertical facets.",
      "description": "Crafted from breathable mineral sandstone composite, this substantial indoor planter grounds tall olive trees, fiddle-leaf figs, or snake plants while protecting wooden floors with cork pads.",
      "attributes": [
        {"k": "Dimensions", "v": "24 x 24 x 22 cm"},
        {"k": "Material", "v": "Carved Sandstone Composite"},
        {"k": "Drainage", "v": "Removable Silicone Plug & Felt Base"},
        {"k": "Placement", "v": "Indoor Living & Covered Balcony"}
      ],
      "images": [
        {"path": "/images/catalog/sandstone-planter.jpg", "alt": "Fluted Sandstone Pedestal Planter with indoor olive plant"}
      ],
      "variants": [
        {"sku": "AURA-PLNT-201-MD", "size": "Medium (25 cm)", "color": "Raw Sandstone", "material": "Natural Sandstone", "style": "Nordic Minimal", "mrp": 239900, "price": 189900, "qty": 12},
        {"sku": "AURA-PLNT-201-LG", "size": "Tall (32 cm)", "color": "Raw Sandstone", "material": "Natural Sandstone", "style": "Nordic Minimal", "mrp": 299900, "price": 249900, "qty": 8}
      ]
    },
    {
      "category_slug": "earthenware-pots",
      "name": "Hand-Thrown Adobe Terracotta Pots (Pair)",
      "slug": "hand-thrown-adobe-terracotta-pots-pair",
      "sku": "AURA-CLAY-202",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 179900,
      "selling_price_paise": 139900,
      "short_description": "Twin wide-bellied handmade clay pots celebrating Indian terracotta craft.",
      "description": "Hand-thrown by regional potters on traditional wheels and open-kiln fired for natural tonal warmth. Ideal for dry botanicals, kitchen herb corners, or rustic veranda styling.",
      "attributes": [
        {"k": "Dimensions", "v": "19 x 18 cm & 17 x 16 cm"},
        {"k": "Material", "v": "100% Natural Uncoated Terracotta"},
        {"k": "Set Includes", "v": "2 Hand-Thrown Clay Pots"},
        {"k": "Origin", "v": "Artisan Cooperative, Karnataka"}
      ],
      "images": [
        {"path": "/images/catalog/terracotta-handi-pots.jpg", "alt": "Pair of Hand-Thrown Adobe Terracotta Pots"}
      ],
      "variants": [
        {"sku": "AURA-CLAY-202-PR", "size": "Set of 2", "color": "Warm Terracotta", "material": "Matte Ceramic", "style": "Artisan", "mrp": 179900, "price": 139900, "qty": 17}
      ]
    },
    {
      "category_slug": "tabletop-accents",
      "name": "Walnut Mango Wood & Honed Marble Tray",
      "slug": "walnut-mango-wood-honed-marble-tray",
      "sku": "AURA-TRAY-301",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 209900,
      "selling_price_paise": 164900,
      "short_description": "Hand-carved walnut-stained mango wood frame inlaid with genuine white marble.",
      "description": "Designed for slow morning coffee rituals or refined vanity organization, this rectangular tray joins rich hand-rubbed mango wood joinery with a smooth honed white marble insert.",
      "attributes": [
        {"k": "Dimensions", "v": "36 x 24 x 3.5 cm"},
        {"k": "Materials", "v": "Seasoned Mango Wood & White Marble"},
        {"k": "Weight", "v": "1.8 kg"},
        {"k": "Care Instructions", "v": "Wipe dry immediately; treat wood occasionally with beeswax"}
      ],
      "images": [
        {"path": "/images/catalog/wood-marble-tray.jpg", "alt": "Walnut Mango Wood and Honed Marble Serving Tray"}
      ],
      "variants": [
        {"sku": "AURA-TRAY-301-MD", "size": "Medium (25 cm)", "color": "Dark Walnut & Marble", "material": "Mango Wood & Marble", "style": "Artisan", "mrp": 209900, "price": 164900, "qty": 20}
      ]
    },
    {
      "category_slug": "wooden-tableware",
      "name": "Hand-Turned Teakwood Bowls & Vessels Set",
      "slug": "hand-turned-teakwood-bowls-vessels-set",
      "sku": "AURA-WOOD-302",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 229900,
      "selling_price_paise": 174900,
      "short_description": "Four-piece solid teakwood decorative bowls and footed cups with natural beeswax finish.",
      "description": "Turned from sustainably sourced Indian teak offcuts, this tactile tabletop quartet includes two low catchall bowls and two footed vessels—each highlighting unique natural grain.",
      "attributes": [
        {"k": "Set Includes", "v": "2 Low Bowls + 2 Footed Wooden Vessels"},
        {"k": "Material", "v": "Solid Seasoned Teakwood"},
        {"k": "Finish", "v": "Food-Safe Cold-Pressed Beeswax"},
        {"k": "Care Instructions", "v": "Hand wipe only; do not soak"}
      ],
      "images": [
        {"path": "/images/catalog/turned-teak-bowls.jpg", "alt": "Hand-Turned Teakwood Bowls and Footed Vessels"}
      ],
      "variants": [
        {"sku": "AURA-WOOD-302-SET", "size": "Set of 4", "color": "Warm Teak", "material": "Teakwood", "style": "Artisan", "mrp": 229900, "price": 174900, "qty": 15}
      ]
    },
    {
      "category_slug": "console-decor-sets",
      "name": "Travertine Console Stone & Book Styling Set",
      "slug": "travertine-console-stone-book-styling-set",
      "sku": "AURA-CONS-401",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 289900,
      "selling_price_paise": 229900,
      "short_description": "Complete console vignette with honed travertine dish, stone object, and linen display books.",
      "description": "Style your hallway console or coffee table in seconds. Includes a turned porous travertine catchall dish, a hand-polished oval travertine orb, and three clothbound decorative volumes in burgundy, sand, and ivory.",
      "attributes": [
        {"k": "Set Contents", "v": "Travertine Tray + Stone Orb + 3 Linen Display Books"},
        {"k": "Tray Diameter", "v": "20 cm"},
        {"k": "Palette", "v": "Cream Travertine, Oat & Burgundy"}
      ],
      "images": [
        {"path": "/images/catalog/travertine-console-set.jpg", "alt": "Travertine Console Stone and Linen Book Styling Set"},
        {"path": "/images/catalog/hero-editorial.jpg", "alt": "Full console table styling arrangement"}
      ],
      "variants": [
        {"sku": "AURA-CONS-401-STD", "size": "Set of 2", "color": "Travertine & Burgundy", "material": "Honed Travertine", "style": "Editorial Modern", "mrp": 289900, "price": 229900, "qty": 13}
      ]
    },
    {
      "category_slug": "console-decor-sets",
      "name": "Warm Lounge Coffee Table Vignette Set",
      "slug": "warm-lounge-coffee-table-vignette-set",
      "sku": "AURA-CONS-402",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 269900,
      "selling_price_paise": 214900,
      "short_description": "Curated living room tabletop bundle with ribbed bronze vase and linen coffee-table editions.",
      "description": "Inspired by calm architectural lounges, this styling bundle pairs a compact fluted metallic-bronze ceramic vessel with two neutral hardcover art books for instant coffee table balance.",
      "attributes": [
        {"k": "Set Includes", "v": "1 Ribbed Ceramic Vase + 2 Linen Art Books"},
        {"k": "Vase Height", "v": "18 cm"},
        {"k": "Ideal Placement", "v": "Center Coffee Table or Credenza"}
      ],
      "images": [
        {"path": "/images/catalog/living-lounge-lamp.jpg", "alt": "Warm Lounge Coffee Table Vignette styled in living room"}
      ],
      "variants": [
        {"sku": "AURA-CONS-402-STD", "size": "Set of 3", "color": "Warm Taupe & Bronze", "material": "Glazed Ceramic", "style": "Editorial Modern", "mrp": 269900, "price": 214900, "qty": 9}
      ]
    },
    {
      "category_slug": "ambient-lighting",
      "name": "Slatted Birch Ambient Floor Lamp",
      "slug": "slatted-birch-ambient-floor-lamp",
      "sku": "AURA-LGHT-501",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 429900,
      "selling_price_paise": 349900,
      "short_description": "Architectural bent-birch slatted shade on a slim brushed steel floor stand.",
      "description": "Casting warm, rhythmic light patterns across neutral walls, the Slatted Birch Ambient Floor Lamp pairs curved natural wood fins with a minimal powder-coated column for cozy evening reading corners.",
      "attributes": [
        {"k": "Dimensions", "v": "145 cm Height x 32 cm Shade Ø"},
        {"k": "Material", "v": "Steam-Bent Birch Veneer & Brushed Steel"},
        {"k": "Bulb Fitting", "v": "E27 Warm LED Compatible (220-240V)"},
        {"k": "Cord & Switch", "v": "2.2 m Braided Cord with Inline Foot Switch"}
      ],
      "images": [
        {"path": "/images/catalog/slatted-floor-lamp.jpg", "alt": "Slatted Birch Ambient Floor Lamp glowing warmly"},
        {"path": "/images/catalog/living-lounge-lamp.jpg", "alt": "Slatted floor lamp styled in neutral living room"}
      ],
      "variants": [
        {"sku": "AURA-LGHT-501-STD", "size": "Standard (145 cm)", "color": "Natural Birch", "material": "Birch Wood & Steel", "style": "Nordic Minimal", "mrp": 429900, "price": 349900, "qty": 9}
      ]
    },
    {
      "category_slug": "ambient-lighting",
      "name": "Ribbed Rice-Paper Cocoon Pendant Lamp",
      "slug": "ribbed-rice-paper-cocoon-pendant-lamp",
      "sku": "AURA-LGHT-502",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 349900,
      "selling_price_paise": 279900,
      "short_description": "Mid-century sculptural oval pendant wrapped in translucent ribbed polymer-silk.",
      "description": "Diffusing harsh overhead glare into a soft, cloud-like glow, this lightweight oval pendant brings iconic mid-century calm over dining tables, reading nooks, or primary bedrooms.",
      "attributes": [
        {"k": "Dimensions", "v": "58 cm Height x 28 cm Diameter"},
        {"k": "Shade", "v": "Tensioned Steel Ribs & Translucent Webbing"},
        {"k": "Drop Cord", "v": "1.8 m Adjustable Canopy Included"},
        {"k": "Voltage", "v": "220-240V E27 Holder (Bulb Not Included)"}
      ],
      "images": [
        {"path": "/images/catalog/rice-paper-pendant-lamp.jpg", "alt": "Ribbed Rice-Paper Cocoon Pendant Lamp"}
      ],
      "variants": [
        {"sku": "AURA-LGHT-502-MD", "size": "Tall (32 cm)", "color": "Warm Ivory", "material": "Rice Paper & Steel", "style": "Editorial Modern", "mrp": 349900, "price": 279900, "qty": 14}
      ]
    },
    {
      "category_slug": "cushions-throws",
      "name": "Washed Belgian Linen Cushion Duo",
      "slug": "washed-belgian-linen-cushion-duo",
      "sku": "AURA-TEXT-601",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 179900,
      "selling_price_paise": 139900,
      "short_description": "Pair of stonewashed oat-cream and warm taupe linen cushion covers with wooden button details.",
      "description": "Woven from breathable pure flax linen and stonewashed for lived-in softness from day one. Features natural wooden button closures and plush microfiber inserts for effortless sofa or bedroom layering.",
      "attributes": [
        {"k": "Dimensions", "v": "45 x 45 cm (18 x 18 in) Pair"},
        {"k": "Fabric", "v": "100% Stonewashed Flax Linen"},
        {"k": "Closure", "v": "Natural Coconut-Shell Button Placket"},
        {"k": "Care Instructions", "v": "Gentle cold wash; line dry in shade"}
      ],
      "images": [
        {"path": "/images/catalog/linen-cushions.jpg", "alt": "Washed Belgian Linen Cushion Duo styled in neutral room"}
      ],
      "variants": [
        {"sku": "AURA-TEXT-601-18", "size": "18 x 18 in (Set of 2)", "color": "Oat Cream & Taupe", "material": "Belgian Linen", "style": "Cozy Minimal", "mrp": 179900, "price": 139900, "qty": 24},
        {"sku": "AURA-TEXT-601-20", "size": "20 x 20 in (Set of 2)", "color": "Oat Cream & Taupe", "material": "Belgian Linen", "style": "Cozy Minimal", "mrp": 209900, "price": 164900, "qty": 14}
      ]
    },
    {
      "category_slug": "cushions-throws",
      "name": "Chunky Cable-Knit Oat Throw Blanket",
      "slug": "chunky-cable-knit-oat-throw-blanket",
      "sku": "AURA-TEXT-602",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 249900,
      "selling_price_paise": 194900,
      "short_description": "Breathable combed-cotton cable-knit throw in soft warm mist-grey oat.",
      "description": "Substantial yet breathable for year-round Indian evenings, this heirloom cable-knit blanket drapes effortlessly across sofa arms or the foot of a bed with tactile architectural ribbing.",
      "attributes": [
        {"k": "Dimensions", "v": "130 x 175 cm"},
        {"k": "Composition", "v": "100% Combed Organic Cotton Knit"},
        {"k": "Weight", "v": "1.25 kg"},
        {"k": "Care Instructions", "v": "Cold delicate wash; dry flat"}
      ],
      "images": [
        {"path": "/images/catalog/cable-knit-throw.jpg", "alt": "Chunky Cable-Knit Throw Blanket draped over sofa"}
      ],
      "variants": [
        {"sku": "AURA-TEXT-602-STD", "size": "130 x 175 cm", "color": "Warm Oat Grey", "material": "Combed Cotton", "style": "Cozy Minimal", "mrp": 249900, "price": 194900, "qty": 18}
      ]
    },
    {
      "category_slug": "cushions-throws",
      "name": "Woven Indigo & Oatmeal Linen Throw",
      "slug": "woven-indigo-oatmeal-linen-throw",
      "sku": "AURA-TEXT-603",
      "product_type": "physical",
      "is_featured": false,
      "mrp_paise": 219900,
      "selling_price_paise": 169900,
      "short_description": "Lofty handloom-inspired cotton-linen throw in deep indigo and natural stripe.",
      "description": "Woven on shuttle looms with crisp ivory pinstripe bands against deep botanical indigo yarn. Finished with soft selvedge edges for armchair lounging or crisp bedding accents.",
      "attributes": [
        {"k": "Dimensions", "v": "135 x 180 cm"},
        {"k": "Composition", "v": "60% Belgian Linen, 40% Long-Staple Cotton"},
        {"k": "Weave", "v": "Heavy Basketweave Stripe"}
      ],
      "images": [
        {"path": "/images/catalog/indigo-linen-throw.jpg", "alt": "Woven Indigo and Oatmeal Striped Linen Throw"}
      ],
      "variants": [
        {"sku": "AURA-TEXT-603-STD", "size": "135 x 180 cm", "color": "Indigo & Oat", "material": "Belgian Linen", "style": "Artisan", "mrp": 219900, "price": 169900, "qty": 15}
      ]
    },
    {
      "category_slug": "wall-mirrors-art",
      "name": "Faceted Sunburst Entryway Wall Mirror",
      "slug": "faceted-sunburst-entryway-wall-mirror",
      "sku": "AURA-MIRR-651",
      "product_type": "physical",
      "is_featured": true,
      "mrp_paise": 399900,
      "selling_price_paise": 319900,
      "short_description": "Sculptural radial bevel-framed circular mirror designed to amplify natural room light.",
      "description": "Anchored by a crystal-clear distortion-free glass center and framed with angled reflective radial facets, this circular wall mirror elevates foyer consoles, powder rooms, and dining walls.",
      "attributes": [
        {"k": "Diameter", "v": "72 cm (28 in) Overall"},
        {"k": "Glass", "v": "5 mm Copper-Free High-Clarity Mirror"},
        {"k": "Mounting", "v": "Reinforced Keyhole Cleat Included"},
        {"k": "Weight", "v": "4.2 kg"}
      ],
      "images": [
        {"path": "/images/catalog/sunburst-wall-mirror.jpg", "alt": "Faceted Sunburst Wall Mirror above console cabinet"}
      ],
      "variants": [
        {"sku": "AURA-MIRR-651-28", "size": "28 in Diameter", "color": "Brushed Silver", "material": "Beveled Glass & Metal", "style": "Editorial Modern", "mrp": 399900, "price": 319900, "qty": 7}
      ]
    },
    {
      "category_slug": "digital-styling-guides",
      "name": "Quiet Living Room Lookbook & Palette Guide (PDF)",
      "slug": "quiet-living-room-lookbook-palette-guide",
      "sku": "AURA-DIG-701",
      "product_type": "digital",
      "is_featured": true,
      "mrp_paise": 59900,
      "selling_price_paise": 39900,
      "short_description": "42-page downloadable styling guide covering console proportions, warm neutral paint codes & ceramic pairings.",
      "description": "Created by the AURA studio team, this high-resolution digital lookbook breaks down room-by-room furniture spacing, natural light pairing, shelf vignette rules (rule of thirds & height triangulation), and curated warm neutral hex/paint codes.",
      "attributes": [
        {"k": "File Format", "v": "Interactive High-Res PDF (42 Pages)"},
        {"k": "Includes", "v": "Paint Codes, Console Templates & Lighting Guide"},
        {"k": "Delivery", "v": "Digital Access After Order Confirmation"}
      ],
      "images": [
        {"path": "/images/catalog/digital-lookbook.jpg", "alt": "Quiet Living Room Lookbook and Material Moodboard PDF"},
        {"path": "/images/catalog/glaze-palette-guide.jpg", "alt": "Ceramic glaze chips and linen swatch reference"}
      ],
      "variants": [
        {"sku": "AURA-DIG-701-PDF", "size": "Digital Edition", "color": "Earth & Clay", "material": "Digital PDF", "style": "Editorial Modern", "mrp": 59900, "price": 39900, "qty": 999}
      ]
    },
    {
      "category_slug": "digital-styling-guides",
      "name": "Ceramic Glaze & Material Swatch Blueprint",
      "slug": "ceramic-glaze-material-swatch-blueprint",
      "sku": "AURA-DIG-702",
      "product_type": "digital",
      "is_featured": false,
      "mrp_paise": 79900,
      "selling_price_paise": 49900,
      "short_description": "Printable moodboard sheets pairing travertine, oak, Belgian linen, and matte clay palettes.",
      "description": "Ideal for interior design students and homeowners planning calm renovations. Includes 12 print-ready moodboard templates, material pairing ratios, and printable A4/4K color cards.",
      "attributes": [
        {"k": "File Format", "v": "PDF Spec Pack + 12 Moodboard Templates"},
        {"k": "Palette", "v": "Terracotta, Travertine, Ivory & Burgundy"},
        {"k": "Resolution", "v": "Print-Ready A4 & 4K Tablet"}
      ],
      "images": [
        {"path": "/images/catalog/glaze-palette-guide.jpg", "alt": "Ceramic Glaze and Material Swatch Blueprint"},
        {"path": "/images/catalog/digital-lookbook.jpg", "alt": "Interior styling moodboard overview"}
      ],
      "variants": [
        {"sku": "AURA-DIG-702-PAK", "size": "Digital Edition", "color": "Earth & Clay", "material": "Digital PDF", "style": "Japandi", "mrp": 79900, "price": 49900, "qty": 999}
      ]
    },
    {
      "category_slug": "digital-styling-guides",
      "name": "Minimalist Living Room CAD & Lighting Plan",
      "slug": "minimalist-living-room-cad-lighting-plan",
      "sku": "AURA-DIG-703",
      "product_type": "digital",
      "is_featured": false,
      "mrp_paise": 99900,
      "selling_price_paise": 64900,
      "short_description": "Downloadable 2D furniture layout, layered lighting checklist & plaster finish spec sheet.",
      "description": "A ready-to-adapt living room architectural guide featuring sofa clearance dimensions, accent chair angles, ambient lamp Kelvin recommendations (2700K–3000K), and limewash plaster wall specifications.",
      "attributes": [
        {"k": "File Format", "v": "PDF + Scaled 2D Floorplan Sheets"},
        {"k": "Room Size", "v": "Adaptable for 12x16 ft to 18x24 ft Living Rooms"},
        {"k": "Delivery", "v": "Instant Digital Access"}
      ],
      "images": [
        {"path": "/images/catalog/modern-living-blueprint.jpg", "alt": "Minimalist Living Room Layout and Lighting Plan"}
      ],
      "variants": [
        {"sku": "AURA-DIG-703-CAD", "size": "Digital Edition", "color": "Warm Ivory", "material": "Digital PDF", "style": "Nordic Minimal", "mrp": 99900, "price": 64900, "qty": 999}
      ]
    }
  ]
  $JSON$;

  v_prod jsonb;
  v_attr jsonb;
  v_img jsonb;
  v_var jsonb;

  v_cat_id uuid;
  v_pid uuid;
  v_vid uuid;

  v_opt_size uuid;
  v_opt_color uuid;
  v_opt_mat uuid;
  v_opt_style uuid;
  v_sig text;
  v_idx integer;
BEGIN
  SELECT id INTO v_size_id FROM public.product_option_types WHERE code = 'size';
  SELECT id INTO v_color_id FROM public.product_option_types WHERE code = 'color';
  SELECT id INTO v_material_id FROM public.product_option_types WHERE code = 'material';
  SELECT id INTO v_style_id FROM public.product_option_types WHERE code = 'style';

  FOR v_prod IN SELECT * FROM jsonb_array_elements(v_catalog) LOOP
    SELECT id INTO v_cat_id FROM public.categories WHERE slug = v_prod->>'category_slug';

    INSERT INTO public.products (
      category_id, name, slug, sku, product_type, status,
      short_description, description,
      mrp_paise, selling_price_paise, has_variants, is_featured
    ) VALUES (
      v_cat_id,
      v_prod->>'name',
      v_prod->>'slug',
      v_prod->>'sku',
      (v_prod->>'product_type')::public.product_type_enum,
      'active',
      v_prod->>'short_description',
      v_prod->>'description',
      (v_prod->>'mrp_paise')::bigint,
      (v_prod->>'selling_price_paise')::bigint,
      true,
      (v_prod->>'is_featured')::boolean
    )
    ON CONFLICT (slug) DO UPDATE SET
      category_id = EXCLUDED.category_id,
      short_description = EXCLUDED.short_description,
      description = EXCLUDED.description,
      mrp_paise = EXCLUDED.mrp_paise,
      selling_price_paise = EXCLUDED.selling_price_paise,
      is_featured = EXCLUDED.is_featured,
      status = 'active'
    RETURNING id INTO v_pid;

    -- Attributes
    v_idx := 1;
    FOR v_attr IN SELECT * FROM jsonb_array_elements(v_prod->'attributes') LOOP
      INSERT INTO public.product_attributes (product_id, attr_key, attr_value, display_order)
      VALUES (v_pid, v_attr->>'k', v_attr->>'v', v_idx)
      ON CONFLICT (product_id, attr_key) DO UPDATE SET
        attr_value = EXCLUDED.attr_value,
        display_order = EXCLUDED.display_order;
      v_idx := v_idx + 1;
    END LOOP;

    -- Images (only insert if none exist yet for this seeded product)
    IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_pid) THEN
      v_idx := 0;
      FOR v_img IN SELECT * FROM jsonb_array_elements(v_prod->'images') LOOP
        INSERT INTO public.product_images (product_id, storage_path, alt_text, display_order, is_primary)
        VALUES (v_pid, v_img->>'path', v_img->>'alt', v_idx, (v_idx = 0));
        v_idx := v_idx + 1;
      END LOOP;
    END IF;

    -- Variants, Option Values & Inventory
    FOR v_var IN SELECT * FROM jsonb_array_elements(v_prod->'variants') LOOP
      INSERT INTO public.product_option_values (option_type_id, value, normalized_value)
      VALUES (v_size_id, v_var->>'size', lower(trim(v_var->>'size')))
      ON CONFLICT (option_type_id, normalized_value) DO UPDATE SET value = EXCLUDED.value
      RETURNING id INTO v_opt_size;

      INSERT INTO public.product_option_values (option_type_id, value, normalized_value)
      VALUES (v_color_id, v_var->>'color', lower(trim(v_var->>'color')))
      ON CONFLICT (option_type_id, normalized_value) DO UPDATE SET value = EXCLUDED.value
      RETURNING id INTO v_opt_color;

      INSERT INTO public.product_option_values (option_type_id, value, normalized_value)
      VALUES (v_material_id, v_var->>'material', lower(trim(v_var->>'material')))
      ON CONFLICT (option_type_id, normalized_value) DO UPDATE SET value = EXCLUDED.value
      RETURNING id INTO v_opt_mat;

      INSERT INTO public.product_option_values (option_type_id, value, normalized_value)
      VALUES (v_style_id, v_var->>'style', lower(trim(v_var->>'style')))
      ON CONFLICT (option_type_id, normalized_value) DO UPDATE SET value = EXCLUDED.value
      RETURNING id INTO v_opt_style;

      v_sig := format(
        'color:%s|material:%s|size:%s|style:%s',
        lower(trim(v_var->>'color')),
        lower(trim(v_var->>'material')),
        lower(trim(v_var->>'size')),
        lower(trim(v_var->>'style'))
      );

      INSERT INTO public.product_variants (
        product_id, sku, title, option_signature, mrp_paise, selling_price_paise, is_active
      ) VALUES (
        v_pid,
        v_var->>'sku',
        (v_var->>'size') || ' / ' || (v_var->>'color'),
        v_sig,
        (v_var->>'mrp')::bigint,
        (v_var->>'price')::bigint,
        true
      )
      ON CONFLICT (product_id, option_signature) DO UPDATE SET
        mrp_paise = EXCLUDED.mrp_paise,
        selling_price_paise = EXCLUDED.selling_price_paise,
        is_active = true
      RETURNING id INTO v_vid;

      INSERT INTO public.product_variant_option_values (variant_id, option_value_id)
      VALUES
        (v_vid, v_opt_size),
        (v_vid, v_opt_color),
        (v_vid, v_opt_mat),
        (v_vid, v_opt_style)
      ON CONFLICT DO NOTHING;

      IF NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_vid) THEN
        INSERT INTO public.inventory (product_id, variant_id, on_hand_qty, reserved_qty, low_stock_threshold)
        VALUES (v_pid, v_vid, (v_var->>'qty')::integer, 0, 5);
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- 4) Active Editorial Banners (Hero + Campaign)
INSERT INTO public.banners (
  title, subtitle, desktop_image_path, mobile_image_path,
  alt_text, link_target, display_order, status
)
SELECT
  'Own the room quietly.',
  'Hand-thrown ceramic vases, honed travertine accents, and warm ambient lighting curated for modern Indian homes.',
  '/images/catalog/hero-editorial.jpg',
  '/images/catalog/hero-editorial.jpg',
  'Warm travertine console table styled with ivory ceramic vases and olive branches',
  '/shop',
  1,
  'active'
WHERE NOT EXISTS (
  SELECT 1 FROM public.banners WHERE title = 'Own the room quietly.'
);

INSERT INTO public.banners (
  title, subtitle, desktop_image_path, mobile_image_path,
  alt_text, link_target, display_order, status
)
SELECT
  'Sculptural Ceramics & Stoneware',
  'Matte terracotta arches, fluted oatmeal vessels, and deep burgundy amphoras crafted to anchor sunlit corners.',
  '/images/catalog/campaign-ceramics.jpg',
  '/images/catalog/campaign-ceramics.jpg',
  'Trio of terracotta, cream fluted, and burgundy ceramic vases on travertine plinth',
  '/category/ceramic-decorative-vases',
  2,
  'active'
WHERE NOT EXISTS (
  SELECT 1 FROM public.banners WHERE title = 'Sculptural Ceramics & Stoneware'
);
