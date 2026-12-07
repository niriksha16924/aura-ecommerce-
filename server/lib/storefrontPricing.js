import { ValidationError } from './errors.js';

export function computeDiscountPercent(mrpPaise, sellingPricePaise) {
  const mrp = Number(mrpPaise);
  const selling = Number(sellingPricePaise);
  if (!mrp || mrp <= 0 || selling >= mrp) return 0;
  return Math.round(((mrp - selling) * 100) / mrp);
}

export function getDescendantCategoryIds(categories = [], rootSlugOrId) {
  if (!rootSlugOrId) return null;
  const target = categories.find(
    (c) => c.slug === rootSlugOrId || String(c.id) === String(rootSlugOrId)
  );
  if (!target) return new Set();

  const ids = new Set([target.id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of categories) {
      if (c.parent_id && ids.has(c.parent_id) && !ids.has(c.id)) {
        ids.add(c.id);
        changed = true;
      }
    }
  }
  return ids;
}

export function enrichCatalogProduct(product, categoryMap = new Map()) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const images = Array.isArray(product.images) ? product.images : [];
  const attributes = Array.isArray(product.attributes) ? product.attributes : [];

  let minSelling = Number(product.selling_price_paise || 0);
  let correspondingMrp = Number(product.mrp_paise || 0);

  if (product.has_variants && variants.length > 0) {
    let best = variants[0];
    for (const v of variants) {
      if (Number(v.selling_price_paise) < Number(best.selling_price_paise)) {
        best = v;
      }
    }
    minSelling = Number(best.selling_price_paise || 0);
    correspondingMrp = Number(best.mrp_paise || 0);
  }

  const availableQty = Number(product.stock?.available_qty ?? 0);
  const lowThreshold = Number(product.stock?.low_stock_threshold ?? 5);
  const primaryImage = images.find((img) => img.is_primary) || images[0] || null;
  const category = categoryMap.get(product.category_id) || null;

  return {
    ...product,
    category,
    primary_image: primaryImage,
    effective_price_paise: minSelling,
    effective_mrp_paise: correspondingMrp,
    discount_percent: computeDiscountPercent(correspondingMrp, minSelling),
    available_qty: availableQty,
    in_stock: availableQty > 0,
    is_low_stock: availableQty > 0 && availableQty <= lowThreshold,
    option_facets: collectProductOptionValues(variants, attributes),
  };
}

function collectProductOptionValues(variants, attributes) {
  const facets = { size: [], color: [], material: [], style: [] };
  for (const v of variants) {
    for (const opt of v.options || []) {
      const code = String(opt.option_type_code || '').toLowerCase();
      if (facets[code] && opt.value && !facets[code].includes(opt.value)) {
        facets[code].push(opt.value);
      }
    }
  }
  for (const attr of attributes) {
    const key = String(attr.attr_key || '').trim().toLowerCase();
    if (facets[key] && attr.attr_value && !facets[key].includes(attr.attr_value)) {
      facets[key].push(attr.attr_value);
    }
  }
  return facets;
}

export function buildCatalogFacets(enrichedProducts = []) {
  const sizes = new Set();
  const colors = new Set();
  const materials = new Set();
  const styles = new Set();
  let minPrice = null;
  let maxPrice = null;

  for (const p of enrichedProducts) {
    for (const s of p.option_facets?.size || []) sizes.add(s);
    for (const c of p.option_facets?.color || []) colors.add(c);
    for (const m of p.option_facets?.material || []) materials.add(m);
    for (const st of p.option_facets?.style || []) styles.add(st);

    const price = Number(p.effective_price_paise || 0);
    if (minPrice === null || price < minPrice) minPrice = price;
    if (maxPrice === null || price > maxPrice) maxPrice = price;
  }

  return {
    sizes: Array.from(sizes).sort(),
    colors: Array.from(colors).sort(),
    materials: Array.from(materials).sort(),
    styles: Array.from(styles).sort(),
    price_range: { min_paise: minPrice ?? 0, max_paise: maxPrice ?? 0 },
  };
}

function matchesFacet(product, facetKey, expectedValue) {
  if (!expectedValue) return true;
  const target = String(expectedValue).trim().toLowerCase();
  return (product.option_facets?.[facetKey] || []).some(
    (v) => String(v).trim().toLowerCase() === target
  );
}

export function filterAndSortProducts(rawProducts = [], rawCategories = [], query = {}) {
  const categoryMap = new Map(rawCategories.map((c) => [c.id, c]));
  const enrichedAll = rawProducts.map((p) => enrichCatalogProduct(p, categoryMap));
  const facets = buildCatalogFacets(enrichedAll);

  const allowedCategoryIds = query.category
    ? getDescendantCategoryIds(rawCategories, query.category)
    : null;

  const qLower = query.q ? String(query.q).trim().toLowerCase() : '';

  const filtered = enrichedAll.filter((p) => {
    if (allowedCategoryIds && !allowedCategoryIds.has(p.category_id)) return false;
    if (query.featured === true && !p.is_featured) return false;
    if (query.inStock === true && !p.in_stock) return false;
    if (query.productType && p.product_type !== query.productType) return false;
    if (query.minPricePaise !== undefined && p.effective_price_paise < query.minPricePaise) {
      return false;
    }
    if (query.maxPricePaise !== undefined && p.effective_price_paise > query.maxPricePaise) {
      return false;
    }
    if (!matchesFacet(p, 'size', query.size)) return false;
    if (!matchesFacet(p, 'color', query.color)) return false;
    if (!matchesFacet(p, 'material', query.material)) return false;
    if (!matchesFacet(p, 'style', query.style)) return false;

    if (qLower) {
      const hay = [
        p.name,
        p.short_description,
        p.description,
        p.sku,
        p.category?.name,
        ...(p.attributes || []).map((a) => `${a.attr_key} ${a.attr_value}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(qLower)) return false;
    }

    return true;
  });

  const sort = query.sort || 'featured';
  filtered.sort((a, b) => {
    if (sort === 'price_asc') return a.effective_price_paise - b.effective_price_paise;
    if (sort === 'price_desc') return b.effective_price_paise - a.effective_price_paise;
    if (sort === 'newest') return new Date(b.created_at) - new Date(a.created_at);
    // featured default
    if (Boolean(b.is_featured) !== Boolean(a.is_featured)) return b.is_featured ? 1 : -1;
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 24), 1), 60);
  const total = filtered.length;
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  return {
    items,
    facets,
    pagination: { page, limit, total, total_pages: totalPages },
  };
}

/**
 * Trusted server-side checkout quote calculator.
 * Computes verified line items, coupon discount, shipping, and GST breakdown.
 */
export function computeCheckoutQuote({
  requestedItems = [],
  catalogProducts = [],
  storeSettings = {},
  shippingSettings = {},
  taxRates = [],
  coupon = null,
  shippingState = '',
}) {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new ValidationError('Your cart is empty.');
  }

  const productMap = new Map(catalogProducts.map((p) => [p.id, p]));
  const taxRateMap = new Map((taxRates || []).map((tr) => [tr.tax_category_id, tr]));

  const storeState = String(storeSettings?.business_state || 'Karnataka').trim().toLowerCase();
  const shipStateNormalized = String(shippingState || '').trim().toLowerCase();
  const isIntrastate = Boolean(shipStateNormalized && shipStateNormalized === storeState);
  const taxRegistered = storeSettings?.tax_registration_status === 'registered';

  let subtotalPaise = 0;
  let mrpTotalPaise = 0;
  let eligibleSubtotalPaise = 0;

  const eligibleProdSet = new Set(coupon?.eligible_product_ids || []);
  const eligibleCatSet = new Set(coupon?.eligible_category_ids || []);
  const couponHasRestrictions = eligibleProdSet.size > 0 || eligibleCatSet.size > 0;

  const lines = requestedItems.map((reqItem) => {
    const product = productMap.get(reqItem.product_id);
    if (!product) {
      throw new ValidationError('One or more items in your cart are no longer available.');
    }

    const quantity = Number(reqItem.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 50) {
      throw new ValidationError(`Invalid quantity for ${product.name}.`);
    }

    let variant = null;
    let unitMrp = Number(product.mrp_paise);
    let unitPrice = Number(product.selling_price_paise);
    let availableQty = Number(product.stock?.available_qty ?? 0);
    let sku = product.sku;

    if (product.has_variants) {
      if (!reqItem.variant_id) {
        throw new ValidationError(`Please select a variant for ${product.name}.`);
      }
      variant = (product.variants || []).find((v) => v.id === reqItem.variant_id);
      if (!variant) {
        throw new ValidationError(`Selected variant for ${product.name} is unavailable.`);
      }
      unitMrp = Number(variant.mrp_paise);
      unitPrice = Number(variant.selling_price_paise);
      availableQty = Number(variant.available_qty ?? 0);
      sku = variant.sku;
    }

    if (availableQty < quantity) {
      throw new ValidationError(
        availableQty === 0
          ? `${product.name}${variant ? ` (${variant.title})` : ''} is currently out of stock.`
          : `Only ${availableQty} left in stock for ${product.name}${variant ? ` (${variant.title})` : ''}.`
      );
    }

    const lineSubtotal = unitPrice * quantity;
    const lineMrpTotal = unitMrp * quantity;
    subtotalPaise += lineSubtotal;
    mrpTotalPaise += lineMrpTotal;

    if (
      coupon &&
      (!couponHasRestrictions ||
        eligibleProdSet.has(product.id) ||
        eligibleCatSet.has(product.category_id))
    ) {
      eligibleSubtotalPaise += lineSubtotal;
    }

    const variantImages = (product.images || []).filter(
      (img) => variant && img.variant_id === variant.id
    );
    const displayImage = variantImages[0] || product.images?.[0] || null;

    return {
      product_id: product.id,
      variant_id: variant ? variant.id : null,
      category_id: product.category_id,
      tax_category_id: product.tax_category_id || null,
      product_name: product.name,
      product_slug: product.slug,
      variant_title: variant ? variant.title : null,
      sku,
      quantity,
      unit_mrp_paise: unitMrp,
      unit_price_paise: unitPrice,
      line_subtotal_paise: lineSubtotal,
      available_qty: availableQty,
      image_path: displayImage?.storage_path || null,
    };
  });

  // Coupon discount
  let discountPaise = 0;
  if (coupon) {
    if (subtotalPaise < Number(coupon.min_order_paise || 0)) {
      throw new ValidationError(
        `Coupon ${coupon.code} requires a minimum order of ₹${(Number(coupon.min_order_paise) / 100).toFixed(2)}.`
      );
    }
    if (eligibleSubtotalPaise <= 0) {
      throw new ValidationError(`Coupon ${coupon.code} does not apply to the selected items.`);
    }
    if (coupon.discount_type === 'percentage') {
      discountPaise = Math.round((eligibleSubtotalPaise * Number(coupon.discount_value)) / 100);
    } else {
      discountPaise = Math.min(Number(coupon.discount_value), eligibleSubtotalPaise);
    }
    if (coupon.max_discount_paise !== null && coupon.max_discount_paise !== undefined) {
      discountPaise = Math.min(discountPaise, Number(coupon.max_discount_paise));
    }
    discountPaise = Math.min(discountPaise, subtotalPaise);
  }

  // Shipping charge
  const shippingConfigured = Boolean(
    shippingSettings?.is_active &&
      shippingSettings.fixed_fee_paise !== null &&
      shippingSettings.fixed_fee_paise !== undefined
  );
  let shippingPaise = 0;
  if (shippingConfigured) {
    const netSubtotal = subtotalPaise - discountPaise;
    const threshold = shippingSettings.free_shipping_threshold_paise;
    if (threshold !== null && threshold !== undefined && netSubtotal >= Number(threshold)) {
      shippingPaise = 0;
    } else {
      shippingPaise = Number(shippingSettings.fixed_fee_paise);
    }
  }

  // GST breakdown
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;
  let remainingDiscount = discountPaise;

  const detailedLines = lines.map((line, index) => {
    let lineDiscount = 0;
    if (discountPaise > 0 && subtotalPaise > 0) {
      if (index === lines.length - 1) {
        lineDiscount = remainingDiscount;
      } else {
        lineDiscount = Math.round((line.line_subtotal_paise / subtotalPaise) * discountPaise);
        remainingDiscount -= lineDiscount;
      }
    }
    const taxable = Math.max(line.line_subtotal_paise - lineDiscount, 0);
    let lineCgst = 0;
    let lineSgst = 0;
    let lineIgst = 0;

    if (taxRegistered && line.tax_category_id) {
      const rate = taxRateMap.get(line.tax_category_id);
      if (rate) {
        if (isIntrastate) {
          lineCgst = Math.round((taxable * Number(rate.cgst_bps || 0)) / 10000);
          lineSgst = Math.round((taxable * Number(rate.sgst_bps || 0)) / 10000);
        } else {
          const igstBps =
            rate.igst_bps ?? Number(rate.cgst_bps || 0) + Number(rate.sgst_bps || 0);
          lineIgst = Math.round((taxable * Number(igstBps)) / 10000);
        }
      }
    }

    cgstPaise += lineCgst;
    sgstPaise += lineSgst;
    igstPaise += lineIgst;

    return {
      ...line,
      discount_paise: lineDiscount,
      cgst_paise: lineCgst,
      sgst_paise: lineSgst,
      igst_paise: lineIgst,
      line_total_paise: taxable + lineCgst + lineSgst + lineIgst,
    };
  });

  const taxPaise = cgstPaise + sgstPaise + igstPaise;
  const grandTotalPaise = Math.max(subtotalPaise - discountPaise + shippingPaise + taxPaise, 0);

  return {
    items: detailedLines,
    currency_code: storeSettings?.currency_code || 'INR',
    mrp_total_paise: mrpTotalPaise,
    product_savings_paise: Math.max(mrpTotalPaise - subtotalPaise, 0),
    subtotal_paise: subtotalPaise,
    discount_paise: discountPaise,
    coupon_code: coupon ? coupon.code : null,
    shipping_paise: shippingPaise,
    shipping_configured: shippingConfigured,
    free_shipping_threshold_paise: shippingSettings?.free_shipping_threshold_paise ?? null,
    tax_registered: taxRegistered,
    tax_registration_status: storeSettings?.tax_registration_status || 'pending',
    is_intrastate: isIntrastate,
    cgst_paise: cgstPaise,
    sgst_paise: sgstPaise,
    igst_paise: igstPaise,
    tax_paise: taxPaise,
    grand_total_paise: grandTotalPaise,
  };
}
