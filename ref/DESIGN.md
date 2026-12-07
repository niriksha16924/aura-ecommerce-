# DESIGN.md --- Premium Home Décor E-commerce Design System

> **Project design direction:** Warm Editorial Luxury\
> **Reference studied:** Uploaded DecorAura home décor storefront
> screenshot\
> **Document purpose:** Primary visual and UX specification for a
> distinct home décor e-commerce brand\
> **Status:** Design blueprint; no implementation code included

------------------------------------------------------------------------

## 0. Evidence, assumptions, and interpretation

This document separates what can be seen in the supplied screenshot from
design decisions recommended for the new store.

### Evidence labels

-   **\[VISIBLE\]** Directly observable in the supplied screenshot.
-   **\[ESTIMATE\]** Approximate visual value inferred from the
    screenshot. It is not an extracted source measurement.
-   **\[RECOMMENDATION\]** A proposed design-system value or behavior
    for the new website.
-   **\[INFERRED\]** A likely interaction or responsive behavior that
    cannot be confirmed from a static screenshot.

The screenshot is 736 × 1307 pixels. It depicts a tall, narrow capture
of a storefront layout, not a verified mobile breakpoint. The original
desktop viewport, source assets, CSS, fonts, animation behavior and
responsive rules are unavailable. Do not treat pixel estimates in this
document as exact measurements.

### Brand and category assumption

The screenshot depicts a home décor store: wall décor, vases and
planters, lighting, table décor, shelves and storage, and home accents.
This document therefore adapts the reference for a **home décor and
lifestyle products store**. "DecorAura" is the reference brand shown in
the image, not a required name for the new brand. Replace the brand
name, logo, product taxonomy, copy and photography with original brand
assets.

------------------------------------------------------------------------

# 1. Design philosophy and visual direction

## 1.1 Design concept

**Warm Editorial Luxury** --- a welcoming, curated home décor shopping
experience that feels like a premium interiors magazine combined with a
practical online store.

The design should communicate: - Warmth, comfort and a sense of home. -
Craft, material quality and considered details. - Premium taste without
feeling inaccessible or overly formal. - Curated discovery rather than
an overwhelming catalogue. - Confidence through clear prices, product
information, delivery details and returns.

## 1.2 What to preserve from the reference

The following characteristics form the visual DNA of the reference:

1.  A slim dark burgundy announcement strip above a light navigation
    bar.
2.  A refined wordmark with a small botanical/leaf-like emblem.
3.  A large split hero: editorial headline and call to action on one
    side, atmospheric living-room photography on the other.
4.  A compact row of service assurances below the hero.
5.  A centered "Shop by Category" heading and a horizontal category-card
    row.
6.  A wide seasonal collection banner using a deep burgundy field and
    warm interior photography.
7.  A featured product grid with large images, product names, prices,
    discount markers and wishlist controls.
8.  A lifestyle inspiration section pairing a room photograph with
    editorial copy and small image previews.
9.  A deep, dark footer with grouped navigation, newsletter signup and
    social links.

## 1.3 Improvements for the new brand

Preserve the sequence and warm editorial mood, but improve usability and
distinctiveness:

-   Give product titles, prices and sale prices stronger readability.
-   Ensure discount badges never obscure product imagery or wishlist
    controls.
-   Use consistent product image crops and card heights.
-   Make service assurances concise and meaningful; link each to
    relevant policy information.
-   Keep the primary shopping action visually dominant.
-   Avoid excessive decorative elements, gradients or shadows.
-   Provide clear focus states and accessible contrast.
-   Use real product photography and original brand copy rather than
    reproducing the reference's exact assets or text.
-   Ensure mobile layouts become intentionally designed single-column or
    horizontal-scroll experiences, not simply a squeezed desktop layout.

## 1.4 Brand personality

  Attribute              Direction
  ---------------------- ------------------------------------------
  Overall mood           Warm, calm, curated, premium
  Visual character       Editorial, tactile, understated
  Energy                 Relaxed and confident
  Photography            Natural, atmospheric, lived-in interiors
  Interface              Clean, quiet, easy to navigate
  Decorative intensity   Low to medium
  Brand voice            Thoughtful, inviting, concise

------------------------------------------------------------------------

# 2. Color system

All values below are **recommended estimates** sampled by visual
judgment from the screenshot's appearance. They are not verified
original brand tokens. Validate the final palette against actual brand
assets and accessibility contrast.

## 2.1 Core palette

  ------------------------------------------------------------------------
  Token                    HEX                     Intended use
  ------------------------ ----------------------- -----------------------
  `color-brand-burgundy`   `#551923`               Announcement strip,
                                                   primary accent, sale
                                                   labels

  `color-burgundy-deep`    `#351116`               Footer, dark
                                                   promotional panels

  `color-burgundy-hover`   `#702633`               Hover/active state for
                                                   burgundy actions

  `color-cream`            `#F8F2ED`               Main page background

  `color-warm-white`       `#FFFBF7`               Cards, form surfaces,
                                                   light panels

  `color-blush`            `#E9D8D1`               Soft background
                                                   sections

  `color-sand`             `#D5C0B1`               Neutral accents and
                                                   image-adjacent surfaces

  `color-taupe`            `#A58F82`               Muted labels and
                                                   secondary decoration

  `color-charcoal`         `#292323`               Main text on light
                                                   backgrounds

  `color-muted`            `#766B66`               Secondary text

  `color-border`           `#E6DAD3`               Dividers, card outlines
                                                   and input borders

  `color-white`            `#FFFFFF`               Text on dark surfaces
                                                   and clean highlights
  ------------------------------------------------------------------------

## 2.2 Semantic colors

  Token         Suggested value   Use
  ------------- ----------------- ---------------------------------
  Success       `#356B4B`         Successful cart/update feedback
  Warning       `#9A641C`         Low-stock or delivery caution
  Error         `#A12D35`         Form errors and failed actions
  Information   `#49677A`         Informational notices

These semantic colors are recommendations and should be contrast-tested
in their actual foreground/background combinations.

## 2.3 Color usage ratio

**\[RECOMMENDATION\]** Use approximately: - 60--70% cream and warm-white
surfaces. - 15--20% product and lifestyle photography. - 8--12% burgundy
and deep-burgundy brand areas. - 5--10% text, borders and supporting
neutrals.

This is a visual balancing guideline, not a measured property of the
reference.

## 2.4 Color rules

-   Use burgundy for important brand moments and primary calls to
    action, not for every button or section.
-   Keep body text charcoal on light backgrounds.
-   Use warm-white cards against a slightly warmer page background to
    create gentle separation.
-   Use deep burgundy for the footer and selected campaign banners.
-   Avoid pure black as the dominant text color; charcoal feels softer
    and fits the warm palette.
-   Do not place small cream text over bright photography unless a
    sufficiently dark overlay provides contrast.
-   Verify all text and interactive states against WCAG contrast
    requirements.

------------------------------------------------------------------------

# 3. Typography system

## 3.1 Typographic character

**\[VISIBLE\]** The reference uses high-contrast, elegant serif-style
display headings and compact, simple sans-serif supporting text.

**\[ESTIMATE\]** The exact fonts cannot be identified reliably from the
screenshot.

## 3.2 Recommended font pairing

Primary recommendation: - **Display/headings:** `Playfair Display` or
`Cormorant Garamond`. - **Body/interface:** `DM Sans` or `Inter`.

Use one display family and one sans-serif family. Do not mix multiple
decorative serif fonts.

Alternative pairings: - `DM Serif Display` + `DM Sans` for a
contemporary editorial look. - `Lora` + `Manrope` for a softer, readable
character.

Load only the weights actually used. Include suitable fallbacks and
ensure the layout remains stable while fonts load.

## 3.3 Type scale

Values are recommended starting points, not measured source sizes.

  Role                    Desktop estimate   Mobile estimate Weight / line-height
  --------------------- ------------------ ----------------- -----------------------------
  Hero heading                   52--64 px         38--44 px Serif 500--600 / 0.98--1.08
  Section heading                34--42 px         28--34 px Serif 500--600 / 1.1
  Promotional heading            38--48 px         30--36 px Serif 500--600 / 1.05
  Product title                  14--16 px         14--15 px Sans 500 / 1.35
  Body copy                      15--17 px         14--16 px Sans 400 / 1.5--1.65
  Navigation                     13--15 px         14--16 px Sans 500
  Price                          14--16 px         14--16 px Sans 600
  Eyebrow/utility                11--12 px         11--12 px Sans 500
  Button                         13--15 px         14--15 px Sans 600

## 3.4 Typography rules

-   Use sentence case for headings and navigation unless the brand
    identity intentionally uses another treatment.
-   Keep hero headings short and broken into deliberate lines.
-   Body copy should be readable, not overly condensed.
-   Use tabular numerals for prices, quantities and cart counts where
    supported.
-   Use letter spacing sparingly. Small positive tracking can help
    uppercase utility labels.
-   Avoid long paragraphs in promotional areas.
-   Keep product title line heights consistent to align product cards.

------------------------------------------------------------------------

# 4. Spacing, sizing and layout system

All spacing values are **\[RECOMMENDATION\]** design tokens. The
screenshot does not reveal exact CSS spacing.

## 4.1 Base spacing scale

Use a 4 px base rhythm:

  Token          Value
  ------------ -------
  `space-1`       4 px
  `space-2`       8 px
  `space-3`      12 px
  `space-4`      16 px
  `space-5`      20 px
  `space-6`      24 px
  `space-8`      32 px
  `space-10`     40 px
  `space-12`     48 px
  `space-16`     64 px
  `space-20`     80 px
  `space-24`     96 px

## 4.2 Container and grid

-   **\[RECOMMENDATION\]** Maximum content width: 1280--1360 px.
-   **\[RECOMMENDATION\]** Desktop side gutters: 40--64 px, reducing as
    the viewport narrows.
-   **\[RECOMMENDATION\]** Tablet side gutters: 24--32 px.
-   **\[RECOMMENDATION\]** Mobile side gutters: 16--20 px.
-   Use a 12-column desktop grid where useful.
-   Use consistent gaps between category and product cards.
-   Align section headings, card grids and content edges to a shared
    container.
-   Full-bleed hero and campaign imagery may extend to viewport edges,
    while text remains aligned to the main content grid.

## 4.3 Section rhythm

-   Desktop section vertical padding: approximately 56--88 px.
-   Tablet section vertical padding: approximately 44--64 px.
-   Mobile section vertical padding: approximately 32--48 px.
-   Keep compact utility strips and product metadata tighter than
    editorial sections.
-   Avoid large empty gaps between related shopping sections.

------------------------------------------------------------------------

# 5. Page structure and section layouts

## 5.1 Homepage order

The recommended homepage sequence follows the reference while improving
conversion clarity.

1.  Announcement bar.
2.  Main navigation/header.
3.  Hero feature.
4.  Service assurance strip.
5.  Shop by category.
6.  Seasonal or campaign collection banner.
7.  Featured products.
8.  Lifestyle inspiration / room styling section.
9.  Optional customer reviews or social proof.
10. Newsletter signup and footer.

The customer review section is an optional addition; it is not visible
in the supplied reference. Include it only if genuine review content is
available.

## 5.2 Announcement bar

**\[VISIBLE\]** A narrow burgundy strip sits at the very top, with short
messages separated by vertical dividers.

Recommended content examples: - Free shipping threshold. - Easy
returns. - New collection or premium service message.

Specifications: - Background: `#551923` (estimated brand burgundy). -
Text: warm white. - Height: approximately 26--32 px desktop; 28--36 px
mobile if wrapping is needed. - Font: 10--12 px. - Center-align on
desktop. - On mobile, show one concise message or use a controlled
rotating message. Do not make essential policy information disappear.

## 5.3 Main header and navigation

**\[VISIBLE\]** A light header contains a left-aligned logo, centered
text navigation and right-side search, account and cart icons.

Recommended desktop structure: - Left: brand wordmark and emblem. -
Center: Home, Shop, Collections, Inspiration, About. - Right: Search,
Account, Wishlist (optional), Cart. - Background: cream/warm white. -
Height: approximately 64--76 px. - Horizontal padding aligned to the
main container. - Bottom border: subtle `color-border`.

Header behavior: - **\[INFERRED\]** The screenshot does not prove
whether the header is sticky. - **\[RECOMMENDATION\]** Use a sticky
header only if it does not consume too much mobile screen space. -
Search opens a clear search field or overlay. - Account opens
sign-in/account routes. - Cart opens a cart drawer or cart page. - Icon
controls must have visible labels for assistive technology and
sufficiently large hit areas.

Desktop navigation: - Use simple text links with generous spacing. -
Highlight the current route with a subtle underline, color shift or
weight change. - A Shop or Collections mega-menu may be used if the
catalogue has enough categories. Keep it organized by category and
featured collection rather than making a decorative oversized panel.

Mobile navigation: - Brand mark/wordmark on the left. - Search and cart
icons on the right where space allows. - Menu button opens a full-height
or large slide-in drawer. - Drawer contains clearly grouped navigation
links and expandable category groups. - Keep cart count visible when
possible. - Do not rely on hover interactions on touch devices.

## 5.4 Hero section

**\[VISIBLE\]** A wide split composition places headline and copy on a
pale warm panel at left and a styled living-room scene at right.

Recommended desktop layout: - Two columns, approximately 40--45% text
and 55--60% image. - Minimum visual height: approximately 420--540 px. -
Text vertically centered with generous inset padding. - Image uses a
full-height crop with a focal point showing the room/product
arrangement. - Headline: large serif display type. - Body: 2--4 short
lines. - Primary CTA: burgundy pill/soft-rounded button. - Secondary
CTA: optional story/video link with play icon.

Content hierarchy: 1. Short headline focused on the value or feeling of
the collection. 2. Supporting description. 3. Primary shopping action.
4. Optional secondary editorial/story action.

Mobile behavior: - Stack text and image, or place the image first only
if the campaign concept benefits from it. - Keep the headline and
primary CTA visible without excessive scrolling. - Use a deliberate
mobile crop with the main product or interior focal point preserved. -
Avoid text placed over busy imagery unless a readable overlay is
applied.

## 5.5 Service assurance strip

**\[VISIBLE\]** Four compact assurance items appear beneath the hero:
shipping, secure payment, returns and support. Each uses a line icon and
two levels of text.

Recommended desktop: - Four equal columns. - Icon left, title and
supporting line right. - Light blush/cream surface. - Top and bottom
spacing around 16--22 px. - Thin separators may be used on wide screens.

Mobile: - Use a 2 × 2 grid or compact horizontally scrollable strip. -
Keep labels concise. - Each item should link to a relevant policy/help
page where appropriate.

Only make claims the store can honor. Do not advertise free shipping,
secure payment guarantees, returns or 24/7 support unless those services
actually exist.

## 5.6 Shop by category

**\[VISIBLE\]** Centered serif heading followed by six category tiles in
one horizontal row. Each tile uses an image with a label panel below.

Recommended behavior: - Use 4--6 visible categories on desktop, based on
catalogue breadth. - Desktop grid: 6 columns when there are six
categories and sufficient width. - Tablet: 3 columns or a horizontal
scroll row. - Mobile: 2 columns or horizontally scrollable cards with a
visible next-card hint. - Image area should be consistent across all
tiles. - Recommended image ratio: 1:1 or 4:3. - Category label area
should have a warm-white background and centered text. - Whole card
should be a clear link with a visible focus state.

Possible category taxonomy: - Wall Art & Décor - Vases & Planters -
Lighting - Tabletop - Storage & Shelving - Decorative Accents

Adapt category names to the actual inventory.

## 5.7 Seasonal collection banner

**\[VISIBLE\]** A wide promotional banner uses deep burgundy, a large
serif heading and copy on the left, and warm styled product photography
on the right.

Recommended layout: - Full-width or container-wide banner. - Desktop
height: approximately 220--300 px. - Text block width: 40--48%. - Image
occupies remaining area, with careful crop. - Background: deep burgundy
or a burgundy-to-deep-burgundy tonal transition. - Text: warm white. -
CTA: cream pill button with burgundy text. - Use seasonal copy only when
the collection is current and inventory is available.

Mobile: - Stack text and image or use image with a solid text panel
below. - Do not shrink text until it becomes unreadable. - Preserve
strong CTA visibility.

## 5.8 Featured products

**\[VISIBLE\]** The reference uses four product cards in a row. Each has
a large rectangular image, wishlist heart, product name, current price,
crossed-out previous price and a small burgundy discount badge.

Recommended desktop grid: - 4 columns at wide desktop. - 3 columns at
medium desktop/tablet landscape. - 2 columns on mobile. - Use consistent
card gaps and image ratios.

Product image: - Recommended ratio: 4:5 for decor products; 1:1 is
acceptable for square catalogue imagery. - Use a consistent neutral or
lifestyle background. - Show the product clearly at thumbnail scale. -
Use object-fit cover for lifestyle imagery and object-fit contain when
product silhouette/details must not be cropped. - Avoid mixing radically
different crops in one grid.

Card content order: 1. Product image. 2. Wishlist action, positioned
within a safe corner inset. 3. Optional sale/new badge. 4. Product
title. 5. Current price. 6. Previous price, if genuinely discounted. 7.
Optional rating, variant or delivery note where useful.

Rules: - Product title should be one or two lines with a consistent card
height. - Current price must be more prominent than the old price. - Do
not display fake markdown discounts. - Use clear accessible labels for
wishlist actions. - A product card should link to the product detail
page; nested actions such as wishlist must not accidentally trigger the
card navigation. - On hover, a second product image or quick-add control
may appear on desktop. On touch devices, provide an explicit button
instead of hover-only functionality.

## 5.9 Lifestyle inspiration section

**\[VISIBLE\]** A split section places a large interior/living-room
image on one side and a pale panel with editorial headline, supporting
text and small room thumbnails on the other. A circular burgundy arrow
appears at the edge.

Recommended purpose: - Show products in real rooms. - Help customers
imagine styling combinations. - Link to a room edit, lookbook, journal
article or shoppable collection.

Recommended behavior: - Main image should be large and atmospheric. -
Supporting thumbnails should link to distinct room stories or
collections. - Arrow must have an accessible name and a clear
destination. - If thumbnails form a carousel, provide visible
previous/next controls and keyboard support.

## 5.10 Footer

**\[VISIBLE\]** The footer is a deep burgundy/near-black panel with a
logo and short brand description, grouped Shop and Help links, a
newsletter form, a divider, copyright and social icons.

Recommended structure: - Brand block: logo and one concise brand
statement. - Shop links: All Products, New Arrivals, Best Sellers,
Collections. - Help links: FAQs, Shipping & Returns, Order Tracking,
Contact. - Newsletter: short benefit statement, email field and submit
control. - Bottom row: copyright, policy links if needed, social links.

Design: - Background: `#351116` estimated. - Text: warm white. -
Secondary text: muted blush/cream. - Divider: subtle low-opacity
warm-white line. - Newsletter field: cream surface with dark text and
clear focus state. - Social icons should link to real brand profiles
only.

Mobile: - Stack footer groups. - Use accordion groups only if they
improve space and remain accessible. - Newsletter field should be full
width. - Keep legal/policy links discoverable.

------------------------------------------------------------------------

# 6. Product listing, product details and shopping experience

The screenshot only shows featured product cards. The following page
specifications are **\[RECOMMENDATION\]** extensions needed for a
complete e-commerce experience.

## 6.1 Shop/category listing page

Include: - Breadcrumbs. - Category title and short introduction. -
Product count. - Sort control. - Filter controls for category, price,
color, material, dimensions, availability and style where relevant. -
Product grid. - Pagination or a clearly labeled load-more pattern.

Filter UX: - Desktop: sidebar or compact filter bar depending on
catalogue size. - Mobile: filter button opens a bottom sheet or
full-screen filter panel. - Show active filters as removable chips. -
Provide a clear "Clear all" action. - Keep sorting separate from
filtering. - Do not hide the current sort selection.

## 6.2 Product detail page

Recommended structure: - Breadcrumbs. - Large product image gallery. -
Product name. - Price and sale price if applicable. - Rating and review
count only when real data exists. - Short product description. - Variant
selectors: finish, color, size or material as relevant. - Quantity
selector. - Add to Cart primary CTA. - Wishlist secondary action. -
Delivery/pincode estimate if supported. - Shipping and return summary. -
Product details: material, dimensions, care, assembly and origin where
known. - Related products or "Complete the look" section. - Reviews and
questions if supported by genuine content.

For home décor, dimensions and materials are important purchase
information. Make them easy to find rather than hiding them deep in an
accordion.

## 6.3 Cart and checkout

Cart: - Clear product thumbnail, name, selected variant, quantity and
price. - Easy quantity update and remove actions. - Subtotal and
shipping explanation. - Promo code field only if supported. - Continue
shopping and checkout actions.

Checkout: - Minimize unnecessary steps. - Explain delivery, payment and
order total before final confirmation. - Show validation messages beside
the relevant fields. - Preserve entered data if validation fails. -
Clearly state applicable shipping charges, taxes and return terms. -
Support the payment methods the business actually offers.

------------------------------------------------------------------------

# 7. Buttons, badges, icons and UI components

## 7.1 Buttons

Primary: - Background: burgundy `#551923`. - Text: warm white. - Shape:
pill or rounded capsule. - Recommended height: 44--48 px desktop; at
least 44 px touch target on mobile. - Horizontal padding: 20--26 px. -
Font: sans-serif, 13--15 px, weight 600. - Hover: slightly lighter
burgundy or subtle elevation. - Focus: clearly visible outline with
sufficient contrast.

Secondary: - Cream/warm-white background. - Burgundy or charcoal text. -
Border optional. - Use for secondary actions such as "Explore
collection" or "Watch story".

Tertiary: - Text link with underline or subtle arrow. - Use for
low-emphasis navigation and supporting actions.

Button rules: - Use clear action labels: "Shop collection", "Add to
cart", "View details". - Avoid vague labels such as "Click here". -
Provide disabled, loading, success and error states. - Never communicate
state by color alone.

## 7.2 Badges

Recommended types: - New - Best seller - Sale - Low stock (only if stock
data is accurate)

Style: - Small pill or compact rounded rectangle. - Burgundy background
for key promotional states. - Warm-white text. - 10--11 px type. - Keep
badge copy short. - Do not place multiple badges on every card.

## 7.3 Icons

**\[VISIBLE\]** The screenshot uses thin, simple line icons for search,
account, cart, shipping, secure payment, returns, support, wishlist and
social networks.

Recommendation: - Use one consistent line-icon family such as Lucide. -
Keep stroke weight consistent, generally around 1.5--2 px. - Use
approximately 18--22 px for header icons and 20--24 px for assurance
icons. - Provide accessible names for icon-only controls. - Use familiar
symbols and avoid decorative icons that could be confused with actions.

## 7.4 Borders and radii

Recommended tokens: - Small controls: 6--8 px. - Product/category cards:
10--14 px. - Large image panels: 0--16 px depending on whether the
section is full bleed. - Pills: 999 px.

The reference appears to use softly rounded category and product cards,
but exact radii are not measurable from the screenshot.

## 7.5 Form controls

-   Use warm-white input backgrounds.
-   Border: `#E6DAD3`.
-   Text: charcoal.
-   Placeholder: muted taupe with adequate contrast.
-   Focus: visible burgundy outline or border.
-   Error message: concise text below the field.
-   Labels must remain visible; do not rely on placeholder text alone.

------------------------------------------------------------------------

# 8. Backgrounds, gradients, shadows, glass effects and depth

## 8.1 Background treatment

**\[VISIBLE\]** The design relies mainly on solid warm cream, blush and
burgundy sections. Product and lifestyle photography supplies most of
the visual richness.

Recommended: - Main canvas: `#F8F2ED`. - Card surfaces: `#FFFBF7`. -
Soft section panels: `#E9D8D1`. - Dark campaign/footer panels:
`#351116`.

## 8.2 Gradients

Gradients are not a dominant visible feature in the reference.

**\[RECOMMENDATION\]** If needed, use only subtle tonal gradients, for
example: - Burgundy campaign: `#551923` to `#351116`. - Cream surface:
`#FFFBF7` to `#F8F2ED`.

Do not introduce bright neon or high-saturation gradients; they conflict
with the warm interiors direction.

## 8.3 Shadows

The screenshot does not clearly reveal strong shadows.

**\[RECOMMENDATION\]** Use restrained depth: - Product cards: very
subtle shadow or border; avoid both heavy shadow and thick border. -
Dropdowns/drawers: soft shadow to separate from the page. - Modal:
stronger but diffuse shadow with a clear backdrop. - Hover: slight
elevation, not a dramatic floating-card effect.

## 8.4 Glassmorphism and glow

No clear glassmorphism or glow treatment is visible. Do not add glass
panels or glowing effects by default. They would weaken the calm,
tactile, premium home décor identity.

------------------------------------------------------------------------

# 9. Animation and interaction specifications

A static screenshot cannot establish any actual animation, hover
behavior, transition duration or interactive state. Everything in this
section is **\[RECOMMENDATION\]**, not a claim about the reference's
implementation.

## 9.1 Motion principles

-   Motion should feel calm, intentional and lightweight.
-   Prioritize feedback and clarity over decoration.
-   Avoid long entrance animations that delay access to products.
-   Respect reduced-motion preferences.
-   Do not animate essential information in a way that makes it hard to
    read.

## 9.2 Recommended interaction patterns

  ------------------------------------------------------------------------
  Element               Interaction                       Suggested timing
  --------------------- --------------------- ----------------------------
  Primary button        Color shift and                        150--200 ms
                        subtle press feedback 

  Product card          Slight image zoom or                   200--300 ms
                        alternate image       

  Wishlist              Heart state change                     150--220 ms
                        with small scale      
                        feedback              

  Cart icon/count       Brief count update                     150--250 ms
                        feedback              

  Navigation dropdown   Fade/slide with clear                  160--220 ms
                        focus handling        

  Cart drawer           Slide in from side                     220--300 ms
                        with backdrop         

  Filter drawer         Slide in or rise from                  220--300 ms
                        bottom on mobile      

  Scroll reveal         Small                                  350--550 ms
                        opacity/translate     
                        transition            

  Image carousel        Smooth controlled                      250--400 ms
                        slide                 
  ------------------------------------------------------------------------

These durations are suggested starting values. Tune them after testing
on real devices.

## 9.3 Hover states

Desktop only: - Product image may scale slightly, approximately
1.02--1.04. - Secondary image may crossfade in if available. - Button
color can shift subtly. - Navigation underline may animate from left to
right. - Category tile can gain a subtle image zoom.

Touch devices must expose equivalent actions through visible controls,
not hover-only states.

## 9.4 Scroll behavior

-   Optional reveal animation for editorial sections.
-   Use small movement distances and restrained opacity transitions.
-   Avoid parallax on essential product content.
-   Do not delay content visibility until animation completes.
-   Ensure content remains visible when JavaScript or animation support
    is unavailable.

## 9.5 Loading and feedback

-   Use image placeholders or skeletons that match the warm neutral
    palette.
-   Show immediate feedback after Add to Cart.
-   Make errors understandable and actionable.
-   Avoid fake progress indicators.
-   Preserve cart state when navigating between pages.

## 9.6 Reduced motion

When the user prefers reduced motion: - Disable nonessential parallax
and large transforms. - Replace animated transitions with immediate or
very short state changes. - Keep all information and actions
available. - Avoid autoplaying motion-heavy media.

------------------------------------------------------------------------

# 10. Responsive design and breakpoints

The supplied image does not establish the original responsive
breakpoints. The following are **\[RECOMMENDATION\]** breakpoints for
implementation and design QA.

  Range          Layout intent
  -------------- -------------------
  Small mobile   320--374 px
  Mobile         375--767 px
  Tablet         768--1023 px
  Desktop        1024--1439 px
  Wide desktop   1440 px and above

Use content-driven breakpoints where the layout needs them; do not treat
these ranges as rigid device definitions.

## 10.1 Desktop

-   Full navigation visible.
-   Hero split into text and image columns.
-   Four or more product columns depending on available width.
-   Category tiles in one row where space permits.
-   Footer columns displayed horizontally.

## 10.2 Tablet

-   Navigation may simplify into a smaller set of links plus menu.
-   Hero columns may become 45/55 or stack if the text becomes cramped.
-   Product grid generally uses 2--3 columns.
-   Category row can wrap or scroll horizontally.
-   Footer can use two columns.

## 10.3 Mobile

-   Compact header with menu, logo and cart/search.
-   Announcement strip must remain short.
-   Hero should stack with an intentionally selected image crop.
-   Assurance items become a 2 × 2 grid or concise scroll row.
-   Category cards become two columns or horizontal scrolling.
-   Product grid uses two columns when product images and titles remain
    readable; use one column only for unusually wide cards or editorial
    feature products.
-   Campaign banner stacks.
-   Inspiration section stacks image and text.
-   Footer groups stack vertically.
-   Forms and important buttons use comfortable touch targets.

## 10.4 Responsive quality rules

-   No horizontal page overflow.
-   No clipped product names or prices.
-   No tiny filter controls.
-   Keep primary actions reachable.
-   Maintain readable line lengths.
-   Ensure image focal points remain visible at each breakpoint.
-   Avoid simply shrinking desktop typography and spacing.
-   Test real widths, not only preset device emulators.

------------------------------------------------------------------------

# 11. Image and asset guidelines

Photography is central to this design direction.

## 11.1 Photography style

Use: - Warm natural light. - Soft shadows and realistic material
textures. - Neutral interiors with restrained burgundy, wood, cream,
brass and earthy accents. - Lived-in spaces rather than sterile product
cutouts alone. - Consistent color grading across product and lifestyle
imagery. - Clear product scale and accurate representation.

Avoid: - Overly saturated filters. - Inconsistent white balance. -
Artificial-looking room composites. - Busy backgrounds that compete with
the product. - Images that misrepresent size, finish, material or color.

## 11.2 Asset types

Prepare distinct assets for: - Hero lifestyle image. - Category
thumbnails. - Seasonal collection banner. - Product listing images. -
Product detail gallery (front, side, detail, scale/context). - Lifestyle
inspiration room scenes. - Brand logo and favicon. - Optional
editorial/story thumbnails.

## 11.3 Recommended image ratios

These are recommended content ratios, not exact source measurements.

  Asset                       Suggested ratio
  --------------------------- --------------------------
  Hero                        16:9 or wide custom crop
  Category tile               1:1 or 4:3
  Product card                4:5
  Product detail primary      4:5 or 1:1
  Campaign banner             2.5:1 to 3:1
  Inspiration room image      4:3 or 3:2
  Small editorial thumbnail   4:3

## 11.4 Image performance and accessibility

-   Use appropriately sized responsive images.
-   Prefer modern formats such as WebP or AVIF where supported.
-   Lazy-load below-the-fold imagery.
-   Do not lazy-load the primary hero image if it is the page's main
    visual content.
-   Set image dimensions or aspect ratios to reduce layout shift.
-   Provide meaningful alt text for informative product images.
-   Use empty alt text for purely decorative imagery.
-   Keep image filenames descriptive and assets organized by
    collection/product.

------------------------------------------------------------------------

# 12. Component design specifications

The following component inventory is the recommended reusable design
system. It is a design specification, not source code.

  Component          Required visual/UX states
  ------------------ ----------------------------------------------------
  AnnouncementBar    Default; optional alternate message
  SiteHeader         Default; scrolled/sticky if used; mobile menu open
  BrandLogo          Light and dark variants
  NavigationLink     Default; hover; active; focus
  MegaMenu           Closed; open; keyboard focused
  Search             Idle; focused; suggestions; no results; results
  IconButton         Default; hover; focus; disabled; active
  HeroSection        Desktop split; mobile stacked
  PrimaryButton      Default; hover; focus; pressed; loading; disabled
  ServiceFeature     Default; linked/focus state
  CategoryCard       Default; hover; focus
  CollectionBanner   Desktop; mobile stacked
  ProductCard        Default; hover; wishlisted; sale; out of stock
  PriceDisplay       Regular; sale; unavailable
  WishlistButton     Unselected; selected; loading
  ProductGrid        Loading; populated; empty; error
  FilterPanel        Closed; open; active filters
  SortControl        Default; selected; focus
  ProductGallery     Default; selected image; zoom if supported
  VariantSelector    Unselected; selected; unavailable
  QuantitySelector   Minimum; normal; maximum
  CartDrawer         Closed; open; empty; populated
  NewsletterForm     Idle; invalid; submitting; success; failure
  Footer             Desktop columns; mobile stacked
  Toast/Feedback     Success; error; information

Keep component behavior consistent across the site. A button, badge,
form field or product card should not change visual language between
pages without a clear reason.

------------------------------------------------------------------------

# 13. Accessibility and usability guidelines

Accessibility is a core design requirement, not a final polish step.

## 13.1 Contrast and readability

-   Target WCAG 2.2 AA contrast for normal text and interactive
    controls.
-   Use at least 4.5:1 contrast for normal-size text and 3:1 for large
    text.
-   Do not assume cream text on every burgundy or photo background is
    automatically accessible; test actual combinations.
-   Keep secondary text readable.
-   Do not use tiny text for delivery, pricing or policy details.

## 13.2 Keyboard and focus

-   All navigation, filters, product actions, dialogs and forms must be
    keyboard accessible.
-   Use a clearly visible focus indicator.
-   Preserve logical focus order.
-   Provide a skip-to-content link.
-   Dialogs and drawers must manage focus correctly and close
    accessibly.

## 13.3 Semantics and assistive technology

-   Use meaningful page headings in a logical hierarchy.
-   Use semantic navigation, main, section and footer landmarks.
-   Give icon-only buttons accessible names.
-   Associate form labels and error messages with their fields.
-   Announce cart updates and important status changes appropriately.
-   Do not use color alone to communicate sale, error, availability or
    selection.

## 13.4 Touch and usability

-   Aim for at least 44 × 44 px touch targets.
-   Keep controls adequately spaced.
-   Make filters, sorting and cart actions discoverable.
-   Provide clear empty states for wishlist, cart and search.
-   Confirm destructive or irreversible actions where appropriate.
-   Avoid auto-advancing carousels; if used, provide pause/stop controls
    and keyboard support.

------------------------------------------------------------------------

# 14. Frontend implementation recommendations

This section records architecture-facing design requirements without
prescribing or generating website code.

## 14.1 Design tokens first

Create a single source of truth for: - Colors. - Typography. -
Spacing. - Container widths. - Radii. - Borders. - Shadows. - Motion
durations and easing. - Breakpoints.

Avoid one-off values scattered across components.

## 14.2 Reusable components

Build the interface from reusable pieces such as: - Header and
navigation. - Buttons and icon buttons. - Product cards and grids. -
Category cards. - Badges and price displays. - Drawers and dialogs. -
Forms and inputs. - Footer groups.

A shared component should have consistent states and responsive rules.

## 14.3 Data-driven product presentation

Product cards and detail pages should receive product information from
structured data rather than embedding product-specific content into the
visual component. The design should accommodate: - Product title. -
Price and optional previous price. - Image gallery. - Category. -
Variants. - Availability. - Rating/reviews where genuine. -
Dimensions/material/care details.

Do not fabricate reviews, discounts, stock levels or delivery promises.

## 14.4 Interaction architecture

-   Keep navigation and shopping actions predictable.
-   Provide visible feedback for cart and wishlist changes.
-   Keep dialogs/drawers accessible.
-   Support direct page navigation and browser back behavior.
-   Preserve cart state as appropriate for the chosen commerce
    architecture.
-   Avoid motion or visual effects that block core interactions.

## 14.5 Performance

-   Prioritize hero and product image performance.
-   Avoid loading every below-the-fold image at once.
-   Use responsive image sizes.
-   Avoid large animation libraries or 3D assets unless the experience
    justifies their cost.
-   Minimize layout shift.
-   Test on average mobile devices and slower network conditions.

------------------------------------------------------------------------

# 15. Design quality checklist

## Visual identity

-   [ ] The site feels warm, premium, editorial and home-focused.
-   [ ] Burgundy, cream and warm neutrals are used consistently.
-   [ ] Display and body typography are clearly differentiated.
-   [ ] The new brand has its own logo, copy and imagery.
-   [ ] Decorative effects do not overpower products.

## Layout

-   [ ] Header, hero and section content align to a consistent grid.
-   [ ] Homepage hierarchy is clear.
-   [ ] Category and product cards use consistent spacing.
-   [ ] Campaign banners have readable text and clear actions.
-   [ ] Footer links are grouped logically.

## Shopping UX

-   [ ] Customers can find categories and products easily.
-   [ ] Search and filters are discoverable.
-   [ ] Product images and details answer key purchase questions.
-   [ ] Prices and discounts are clear and accurate.
-   [ ] Cart and checkout actions provide feedback.
-   [ ] Shipping, returns and payment claims are accurate.

## Responsive

-   [ ] Mobile header and menu are usable.
-   [ ] Hero content is readable on small screens.
-   [ ] Product grid is comfortable to browse.
-   [ ] Filters work on touch devices.
-   [ ] No horizontal overflow or clipped content exists.
-   [ ] Footer remains easy to navigate.

## Accessibility

-   [ ] Contrast has been checked.
-   [ ] Keyboard navigation works.
-   [ ] Focus states are visible.
-   [ ] Icon buttons have accessible names.
-   [ ] Forms have labels and useful error messages.
-   [ ] Reduced motion is respected.
-   [ ] Images have appropriate alt text.

## Performance and polish

-   [ ] Images use suitable dimensions and formats.
-   [ ] Layout shift is minimized.
-   [ ] Animation is subtle and purposeful.
-   [ ] Loading, empty, error and success states are designed.
-   [ ] The experience has been checked on real mobile and desktop
    widths.

------------------------------------------------------------------------

# 16. Implementation priorities

Use this order when the design is eventually translated into a working
store.

## Priority 1 --- Establish the visual foundation

1.  Confirm brand name, logo and product category taxonomy.
2.  Finalize palette and typography.
3.  Define spacing, grid, radii and component tokens.
4.  Prepare a consistent image direction and asset set.

## Priority 2 --- Build the core shopping shell

1.  Header and navigation.
2.  Homepage hero.
3.  Category navigation.
4.  Product card and product grid.
5.  Footer.

## Priority 3 --- Complete the shopping journey

1.  Shop/category listing.
2.  Search and filters.
3.  Product detail page.
4.  Wishlist.
5.  Cart and checkout.

## Priority 4 --- Add editorial and premium details

1.  Seasonal campaign banner.
2.  Lifestyle inspiration section.
3.  Subtle hover and scroll interactions.
4.  Loading, empty and feedback states.
5.  Optional review and social-proof modules.

## Priority 5 --- Validate and refine

1.  Responsive QA.
2.  Accessibility QA.
3.  Image and performance optimization.
4.  Cross-browser interaction testing.
5.  Final visual consistency review.

------------------------------------------------------------------------

# 17. Final design direction summary

The new store should be an original **Warm Editorial Luxury home décor
e-commerce experience**.

### Keep from the reference

-   Burgundy announcement strip.
-   Light, elegant navigation.
-   Serif editorial headings.
-   Split lifestyle hero.
-   Service assurance row.
-   Category image tiles.
-   Burgundy seasonal campaign banner.
-   Featured product grid.
-   Room inspiration section.
-   Deep burgundy footer.

### Improve for the new brand

-   Stronger mobile-first behavior.
-   More accessible contrast and touch targets.
-   Better product information and filtering.
-   Clearer product-card action hierarchy.
-   Realistic, consistent photography.
-   Honest shipping, returns and support messaging.
-   Complete product detail, cart and checkout experiences.
-   Thoughtful reduced-motion behavior and loading states.

### Do not copy

-   The DecorAura name, logo, exact copy, product imagery or proprietary
    assets.
-   Exact section content or promotional claims.
-   Any interaction behavior that cannot be verified from the
    screenshot.

**Design principle:** Make the home feel desirable, make the products
easy to understand, and make the path to purchase feel effortless.

------------------------------------------------------------------------

## Appendix A --- Recommended design handoff package

Alongside this `DESIGN.md`, the eventual design handoff should contain:

1.  Original brand logo and favicon.
2.  Color palette swatches with approved HEX values.
3.  Font family and weight list.
4.  Homepage desktop and mobile references/wireframes.
5.  Shop listing and product detail page references.
6.  Cart and checkout flow references.
7.  Product photography and image crop guidance.
8.  Component/state inventory.
9.  Accessibility and responsive QA notes.

## Appendix B --- Open decisions to confirm before implementation

These are business/product decisions not answerable from the screenshot:

-   Final brand name and logo.
-   Exact product categories and catalogue size.
-   Primary customer segment and price positioning.
-   Shipping regions, charges and delivery estimates.
-   Return and refund policy.
-   Payment methods and checkout requirements.
-   Whether customer accounts and wishlists are required.
-   Whether product reviews are available.
-   Whether the store needs multiple languages or currencies.
-   Whether collections are seasonal, permanent or both.

Do not invent these details during implementation. Confirm them with the
store owner and reflect the answers in the final content and UX.
