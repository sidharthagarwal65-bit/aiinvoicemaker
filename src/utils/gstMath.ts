import {
  GstDocument,
  HsnTaxSummaryRow,
  INDIAN_STATE_CODES,
  LineItem,
  RetailUnit,
  StoreProfile,
  TaxType,
} from '../types/gst';

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatNumberIN(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function validateGSTIN(gstin: string | null | undefined): {
  valid: boolean;
  stateCode?: string;
  stateName?: string;
} {
  if (!gstin || !gstin.trim()) {
    return { valid: false };
  }
  const normalized = gstin.trim().toUpperCase();
  const regex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  if (!regex.test(normalized)) {
    return { valid: false };
  }
  const stateCode = normalized.slice(0, 2);
  const stateMatch = INDIAN_STATE_CODES.find((s) => s.code === stateCode);
  return {
    valid: true,
    stateCode,
    stateName: stateMatch?.name,
  };
}

export function recalculateLineItem(item: LineItem, taxType: TaxType): LineItem {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const unitPrice = Math.max(0, Number(item.unit_price) || 0);
  const discount = Math.max(0, Number(item.discount_amount) || 0);
  const gstRate = Math.max(0, Number(item.gst_rate_percent) || 0);

  const gross = round2(unitPrice * qty);
  const taxableValue = round2(Math.max(0, gross - discount));

  if (taxType === 'INTER_STATE_IGST') {
    const igstRate = gstRate;
    const igstAmount = round2(taxableValue * (igstRate / 100));
    const lineTotal = round2(taxableValue + igstAmount);
    return {
      ...item,
      quantity: qty,
      unit_price: round2(unitPrice),
      discount_amount: round2(discount),
      taxable_value: taxableValue,
      gst_rate_percent: gstRate,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: igstRate,
      igst_amount: igstAmount,
      line_total: lineTotal,
    };
  }

  const halfRate = round2(gstRate / 2);
  const cgstAmount = round2(taxableValue * (halfRate / 100));
  const sgstAmount = round2(taxableValue * (halfRate / 100));
  const lineTotal = round2(taxableValue + cgstAmount + sgstAmount);

  return {
    ...item,
    quantity: qty,
    unit_price: round2(unitPrice),
    discount_amount: round2(discount),
    taxable_value: taxableValue,
    gst_rate_percent: gstRate,
    cgst_rate: halfRate,
    cgst_amount: cgstAmount,
    sgst_rate: halfRate,
    sgst_amount: sgstAmount,
    igst_rate: 0,
    igst_amount: 0,
    line_total: lineTotal,
  };
}

export function recalculateInvoice(doc: GstDocument, applyNearestRupeeRoundOff = true): GstDocument {
  const safeMeta = {
    invoice_number: doc.invoice_meta?.invoice_number || 'INV-001',
    invoice_date: doc.invoice_meta?.invoice_date || new Date().toISOString().slice(0, 10),
    tax_type: (doc.invoice_meta?.tax_type || 'INTRA_STATE_CGST_SGST') as TaxType,
  };
  const safeParty = {
    name: doc.party_details?.name || 'Cash Customer',
    gstin: doc.party_details?.gstin ?? null,
    state: doc.party_details?.state || 'Delhi',
    state_code: doc.party_details?.state_code || '07',
  };

  const taxType = safeMeta.tax_type;
  const rawItems = Array.isArray(doc.line_items) ? doc.line_items : [];
  const recalculatedItems = rawItems.map((item) => recalculateLineItem(item, taxType));

  const totalTaxable = round2(recalculatedItems.reduce((sum, i) => sum + i.taxable_value, 0));
  const totalCgst = round2(recalculatedItems.reduce((sum, i) => sum + i.cgst_amount, 0));
  const totalSgst = round2(recalculatedItems.reduce((sum, i) => sum + i.sgst_amount, 0));
  const totalIgst = round2(recalculatedItems.reduce((sum, i) => sum + i.igst_amount, 0));

  const exactGrand = round2(totalTaxable + totalCgst + totalSgst + totalIgst);
  let roundOff = 0;
  let grandTotal = exactGrand;

  if (applyNearestRupeeRoundOff) {
    const roundedRupee = Math.round(exactGrand);
    const diff = round2(roundedRupee - exactGrand);
    if (Math.abs(diff) <= 0.5 && Math.abs(diff) > 0) {
      roundOff = diff;
      grandTotal = roundedRupee;
    }
  }

  const isPurchase = doc.document_type === 'PURCHASE_BILL';
  const dominantRate =
    recalculatedItems.length > 0
      ? recalculatedItems.reduce(
          (prev, cur) => (cur.taxable_value > prev.taxable_value ? cur : prev),
          recalculatedItems[0]
        ).gst_rate_percent
      : 0;

  const existingTally = doc.tally_prime_mapping ?? {
    voucher_type: isPurchase ? ('Purchase' as const) : ('Sales' as const),
    party_ledger_name: 'Cash',
    accounting_ledger: '',
    cgst_ledger: '',
    sgst_ledger: '',
    igst_ledger: '',
  };

  const updatedTally = {
    ...existingTally,
    voucher_type: isPurchase ? ('Purchase' as const) : ('Sales' as const),
    party_ledger_name:
      existingTally.party_ledger_name ||
      (safeParty.name && safeParty.name !== 'Cash Customer' ? safeParty.name : 'Cash'),
    accounting_ledger:
      existingTally.accounting_ledger ||
      `${isPurchase ? 'GST Purchase' : 'GST Sales'} @ ${dominantRate}%`,
    cgst_ledger: isPurchase ? 'Input CGST' : 'Output CGST',
    sgst_ledger: isPurchase ? 'Input SGST' : 'Output SGST',
    igst_ledger: isPurchase ? 'Input IGST' : 'Output IGST',
  };

  return {
    ...doc,
    document_type: doc.document_type || 'COUNTER_ESTIMATE',
    confidence_score: Number.isFinite(doc.confidence_score) ? doc.confidence_score : 1,
    needs_manual_review: Boolean(doc.needs_manual_review),
    review_notes: doc.review_notes || '',
    party_details: safeParty,
    invoice_meta: safeMeta,
    line_items: recalculatedItems,
    totals: {
      total_taxable_value: totalTaxable,
      total_cgst: totalCgst,
      total_sgst: totalSgst,
      total_igst: totalIgst,
      round_off: roundOff,
      grand_total: grandTotal,
    },
    tally_prime_mapping: updatedTally,
  };
}

export function convertPricesInclusiveToExclusive(doc: GstDocument): GstDocument {
  const updatedItems = doc.line_items.map((item) => {
    const rate = item.gst_rate_percent || 0;
    if (rate <= 0) return item;
    const exclusivePrice = round2(item.unit_price / (1 + rate / 100));
    const exclusiveDiscount = round2(item.discount_amount / (1 + rate / 100));
    return {
      ...item,
      unit_price: exclusivePrice,
      discount_amount: exclusiveDiscount,
    };
  });
  return recalculateInvoice({ ...doc, line_items: updatedItems });
}

export function computeHsnSummary(doc: GstDocument): HsnTaxSummaryRow[] {
  const map = new Map<string, HsnTaxSummaryRow>();

  for (const item of doc.line_items) {
    const hsn = (item.hsn_code || '0000').trim();
    const key = `${hsn}::${item.gst_rate_percent}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        hsn_code: hsn,
        gst_rate_percent: item.gst_rate_percent,
        taxable_value: item.taxable_value,
        cgst_rate: item.cgst_rate,
        cgst_amount: item.cgst_amount,
        sgst_rate: item.sgst_rate,
        sgst_amount: item.sgst_amount,
        igst_rate: item.igst_rate,
        igst_amount: item.igst_amount,
        total_tax: round2(item.cgst_amount + item.sgst_amount + item.igst_amount),
      });
    } else {
      existing.taxable_value = round2(existing.taxable_value + item.taxable_value);
      existing.cgst_amount = round2(existing.cgst_amount + item.cgst_amount);
      existing.sgst_amount = round2(existing.sgst_amount + item.sgst_amount);
      existing.igst_amount = round2(existing.igst_amount + item.igst_amount);
      existing.total_tax = round2(existing.cgst_amount + existing.sgst_amount + existing.igst_amount);
    }
  }

  return Array.from(map.values());
}

export interface TallyLedgerEntryRow {
  particulars: string;
  subtext?: string;
  debit: number;
  credit: number;
}

export function buildTallyDoubleEntryRows(doc: GstDocument): TallyLedgerEntryRow[] {
  const isPurchase = doc.tally_prime_mapping.voucher_type === 'Purchase';
  const rows: TallyLedgerEntryRow[] = [];

  const partyName = doc.tally_prime_mapping.party_ledger_name || doc.party_details.name || 'Cash';
  if (isPurchase) {
    rows.push({
      particulars: partyName,
      subtext: doc.party_details.gstin
        ? `Sundry Creditors · GSTIN ${doc.party_details.gstin}`
        : 'Sundry Creditors / Cash',
      debit: 0,
      credit: doc.totals.grand_total,
    });
  } else {
    rows.push({
      particulars: partyName,
      subtext: doc.party_details.gstin
        ? `Sundry Debtors · GSTIN ${doc.party_details.gstin}`
        : 'Cash-in-Hand / Sundry Debtors',
      debit: doc.totals.grand_total,
      credit: 0,
    });
  }

  // Group item taxable values by GST slab so multi-rate bills map cleanly like TallyPrime
  const slabTotals = new Map<number, number>();
  for (const item of doc.line_items) {
    slabTotals.set(
      item.gst_rate_percent,
      round2((slabTotals.get(item.gst_rate_percent) ?? 0) + item.taxable_value)
    );
  }

  const singleSlab = slabTotals.size <= 1;
  for (const [rate, amount] of slabTotals.entries()) {
    const ledgerName = singleSlab
      ? doc.tally_prime_mapping.accounting_ledger
      : `${isPurchase ? 'GST Purchase' : 'GST Sales'} @ ${rate}%`;
    rows.push({
      particulars: ledgerName,
      subtext: `${isPurchase ? 'Purchase Accounts' : 'Sales Accounts'} · GST ${rate}%`,
      debit: isPurchase ? amount : 0,
      credit: isPurchase ? 0 : amount,
    });
  }

  if (doc.invoice_meta.tax_type === 'INTRA_STATE_CGST_SGST') {
    if (doc.totals.total_cgst > 0) {
      rows.push({
        particulars: doc.tally_prime_mapping.cgst_ledger,
        subtext: 'Duties & Taxes · CGST',
        debit: isPurchase ? doc.totals.total_cgst : 0,
        credit: isPurchase ? 0 : doc.totals.total_cgst,
      });
    }
    if (doc.totals.total_sgst > 0) {
      rows.push({
        particulars: doc.tally_prime_mapping.sgst_ledger,
        subtext: 'Duties & Taxes · SGST',
        debit: isPurchase ? doc.totals.total_sgst : 0,
        credit: isPurchase ? 0 : doc.totals.total_sgst,
      });
    }
  } else if (doc.totals.total_igst > 0) {
    rows.push({
      particulars: doc.tally_prime_mapping.igst_ledger,
      subtext: 'Duties & Taxes · IGST',
      debit: isPurchase ? doc.totals.total_igst : 0,
      credit: isPurchase ? 0 : doc.totals.total_igst,
    });
  }

  if (Math.abs(doc.totals.round_off) > 0) {
    const r = doc.totals.round_off;
    const isDebit = isPurchase ? r > 0 : r < 0;
    rows.push({
      particulars: 'Round Off',
      subtext: 'Indirect Expenses / Income',
      debit: isDebit ? Math.abs(r) : 0,
      credit: isDebit ? 0 : Math.abs(r),
    });
  }

  return rows;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return TENS[tens] + (ones ? ` ${ONES[ones]}` : '');
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));

  return parts.join(' ').trim();
}

export function numberToIndianWords(amount: number): string {
  const safe = Math.max(0, round2(amount));
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  const rupeeText = `${integerToIndianWords(rupees)} Rupees`;
  if (paise > 0) {
    return `INR ${rupeeText} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `INR ${rupeeText} Only`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toTallyDate(isoDate: string): string {
  const cleaned = isoDate.replace(/[^0-9]/g, '');
  if (cleaned.length === 8) return cleaned;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function buildVoucherNarration(doc: GstDocument): string {
  const isPurchase = doc.tally_prime_mapping.voucher_type === 'Purchase';
  const action = isPurchase ? 'Purchased goods from' : 'Sold goods to';
  const party = doc.party_details.name || 'Cash Customer';
  return `${action} ${party} vide Invoice No. ${doc.invoice_meta.invoice_number} dated ${doc.invoice_meta.invoice_date}`;
}

export function generateTallyPrimeXML(
  doc: GstDocument,
  store: StoreProfile,
  includeMasters = false
): string {
  const voucherType = doc.tally_prime_mapping.voucher_type;
  const isPurchase = voucherType === 'Purchase';
  const tallyDate = toTallyDate(doc.invoice_meta.invoice_date);
  const partyLedger = doc.tally_prime_mapping.party_ledger_name || 'Cash';
  const partyState = doc.party_details.state || store.state;
  const partyGstin = doc.party_details.gstin || '';
  const invNo = doc.invoice_meta.invoice_number;
  const narration = buildVoucherNarration(doc);

  const partySign = isPurchase ? '' : '-';
  const partyDeemedPositive = isPurchase ? 'No' : 'Yes';
  const ledgerSign = isPurchase ? '-' : '';
  const ledgerDeemedPositive = isPurchase ? 'Yes' : 'No';

  const uniqueRates = new Set(doc.line_items.map((i) => i.gst_rate_percent));
  const useMultiSlab = uniqueRates.size > 1;

  const getItemAccountingLedger = (rate: number) =>
    useMultiSlab
      ? `${isPurchase ? 'GST Purchase' : 'GST Sales'} @ ${rate}%`
      : doc.tally_prime_mapping.accounting_ledger;

  const masterMessages: string[] = [];
  if (includeMasters) {
    if (partyLedger.toLowerCase() !== 'cash') {
      masterMessages.push(`        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <LEDGER NAME="${escapeXml(partyLedger)}" ACTION="Create">
            <NAME>${escapeXml(partyLedger)}</NAME>
            <PARENT>${isPurchase ? 'Sundry Creditors' : 'Sundry Debtors'}</PARENT>
            <COUNTRYOFRESIDENCE>India</COUNTRYOFRESIDENCE>
            <LEDSTATENAME>${escapeXml(partyState)}</LEDSTATENAME>
            ${partyGstin ? `<PARTYGSTIN>${escapeXml(partyGstin)}</PARTYGSTIN>` : ''}
            <GSTREGISTRATIONTYPE>${partyGstin ? 'Regular' : 'Unregistered'}</GSTREGISTRATIONTYPE>
          </LEDGER>
        </TALLYMESSAGE>`);
    }

    const accountingLedgers = Array.from(
      new Set(doc.line_items.map((i) => getItemAccountingLedger(i.gst_rate_percent)))
    );
    for (const accLedger of accountingLedgers) {
      masterMessages.push(`        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <LEDGER NAME="${escapeXml(accLedger)}" ACTION="Create">
            <NAME>${escapeXml(accLedger)}</NAME>
            <PARENT>${isPurchase ? 'Purchase Accounts' : 'Sales Accounts'}</PARENT>
            <GSTAPPLICABLE>&#4; Applicable</GSTAPPLICABLE>
          </LEDGER>
        </TALLYMESSAGE>`);
    }

    const uniqueUnits = Array.from(new Set(doc.line_items.map((i) => i.unit)));
    for (const unit of uniqueUnits) {
      masterMessages.push(`        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <UNIT NAME="${escapeXml(unit)}" ACTION="Create">
            <NAME>${escapeXml(unit)}</NAME>
            <ISSIMPLEUNIT>Yes</ISSIMPLEUNIT>
          </UNIT>
        </TALLYMESSAGE>`);
    }

    const seenItems = new Set<string>();
    for (const item of doc.line_items) {
      if (seenItems.has(item.item_name)) continue;
      seenItems.add(item.item_name);
      masterMessages.push(`        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <STOCKITEM NAME="${escapeXml(item.item_name)}" ACTION="Create">
            <NAME>${escapeXml(item.item_name)}</NAME>
            <BASEUNITS>${escapeXml(item.unit)}</BASEUNITS>
            <GSTAPPLICABLE>&#4; Applicable</GSTAPPLICABLE>
            <GSTTYPEOFSUPPLY>Goods</GSTTYPEOFSUPPLY>
            <HSNCODE>${escapeXml(item.hsn_code)}</HSNCODE>
            <GSTRATE>${item.gst_rate_percent}</GSTRATE>
          </STOCKITEM>
        </TALLYMESSAGE>`);
    }
  }

  const taxEntries: string[] = [];
  if (doc.invoice_meta.tax_type === 'INTRA_STATE_CGST_SGST') {
    if (doc.totals.total_cgst > 0) {
      taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(doc.tally_prime_mapping.cgst_ledger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <AMOUNT>${ledgerSign}${doc.totals.total_cgst.toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
    }
    if (doc.totals.total_sgst > 0) {
      taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(doc.tally_prime_mapping.sgst_ledger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <AMOUNT>${ledgerSign}${doc.totals.total_sgst.toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
    }
  } else if (doc.totals.total_igst > 0) {
    taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(doc.tally_prime_mapping.igst_ledger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <AMOUNT>${ledgerSign}${doc.totals.total_igst.toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
  }

  if (Math.abs(doc.totals.round_off) > 0) {
    const rOff = doc.totals.round_off;
    const roundSign = isPurchase ? (rOff >= 0 ? '-' : '') : rOff >= 0 ? '' : '-';
    const roundDeemed = roundSign === '-' ? 'Yes' : 'No';
    taxEntries.push(`          <LEDGERENTRIES.LIST>
            <LEDGERNAME>Round Off</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${roundDeemed}</ISDEEMEDPOSITIVE>
            <AMOUNT>${roundSign}${Math.abs(rOff).toFixed(2)}</AMOUNT>
          </LEDGERENTRIES.LIST>`);
  }

  const inventoryEntries = doc.line_items
    .map((item) => {
      const accLedger = escapeXml(getItemAccountingLedger(item.gst_rate_percent));
      return `          <ALLINVENTORYENTRIES.LIST>
            <STOCKITEMNAME>${escapeXml(item.item_name)}</STOCKITEMNAME>
            <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
            <RATE>${item.unit_price.toFixed(2)}/${escapeXml(item.unit)}</RATE>
            <AMOUNT>${ledgerSign}${item.taxable_value.toFixed(2)}</AMOUNT>
            <ACTUALQTY>${item.quantity} ${escapeXml(item.unit)}</ACTUALQTY>
            <BILLEDQTY>${item.quantity} ${escapeXml(item.unit)}</BILLEDQTY>
            <GSTOVRDNTAXABILITY>Taxable</GSTOVRDNTAXABILITY>
            <GSTOVRDNTYPEOFSUPPLY>Goods</GSTOVRDNTYPEOFSUPPLY>
            <HSNCODE>${escapeXml(item.hsn_code)}</HSNCODE>
            <GSTRATE>${item.gst_rate_percent}</GSTRATE>
            <ACCOUNTINGALLOCATIONS.LIST>
              <LEDGERNAME>${accLedger}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${ledgerDeemedPositive}</ISDEEMEDPOSITIVE>
              <AMOUNT>${ledgerSign}${item.taxable_value.toFixed(2)}</AMOUNT>
            </ACCOUNTINGALLOCATIONS.LIST>
          </ALLINVENTORYENTRIES.LIST>`;
    })
    .join('\n');

  return `<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(store.business_name)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${masterMessages.length > 0 ? masterMessages.join('\n') + '\n' : ''}        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${voucherType}" ACTION="Create" OBJVIEW="Invoice Voucher View">
            <DATE>${tallyDate}</DATE>
            <EFFECTIVEDATE>${tallyDate}</EFFECTIVEDATE>
            <VOUCHERTYPENAME>${voucherType}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${escapeXml(invNo)}</VOUCHERNUMBER>
            <REFERENCE>${escapeXml(invNo)}</REFERENCE>
            <PARTYLEDGERNAME>${escapeXml(partyLedger)}</PARTYLEDGERNAME>
            <PARTYNAME>${escapeXml(doc.party_details.name)}</PARTYNAME>
            <BASICBUYERNAME>${escapeXml(isPurchase ? store.business_name : doc.party_details.name)}</BASICBUYERNAME>
            <COUNTRYOFRESIDENCE>India</COUNTRYOFRESIDENCE>
            <STATENAME>${escapeXml(partyState)}</STATENAME>
            <PLACEOFSUPPLY>${escapeXml(partyState)}</PLACEOFSUPPLY>
            ${partyGstin ? `<PARTYGSTIN>${escapeXml(partyGstin)}</PARTYGSTIN>` : ''}
            <GSTREGISTRATIONTYPE>${partyGstin ? 'Regular' : 'Unregistered'}</GSTREGISTRATIONTYPE>
            <NARRATION>${escapeXml(narration)}</NARRATION>
            <PERSISTEDVIEW>Invoice Voucher View</PERSISTEDVIEW>
            <ISINVOICE>Yes</ISINVOICE>
            <LEDGERENTRIES.LIST>
              <LEDGERNAME>${escapeXml(partyLedger)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${partyDeemedPositive}</ISDEEMEDPOSITIVE>
              <ISPARTYLEDGER>Yes</ISPARTYLEDGER>
              <AMOUNT>${partySign}${doc.totals.grand_total.toFixed(2)}</AMOUNT>
            </LEDGERENTRIES.LIST>
${taxEntries.join('\n')}
${inventoryEntries}
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

function csvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateGstrCsv(doc: GstDocument, store: StoreProfile): string {
  const headers = [
    'Voucher Type',
    'Invoice Number',
    'Invoice Date',
    'Seller/Buyer Name',
    'Party GSTIN',
    'Place of Supply',
    'Item Name',
    'HSN Code',
    'Quantity',
    'Unit',
    'Unit Rate',
    'Discount',
    'Taxable Value',
    'GST Rate %',
    'CGST Amount',
    'SGST Amount',
    'IGST Amount',
    'Line Total',
  ];

  const rows = doc.line_items.map((item) => [
    doc.tally_prime_mapping.voucher_type,
    doc.invoice_meta.invoice_number,
    doc.invoice_meta.invoice_date,
    doc.party_details.name,
    doc.party_details.gstin || 'Unregistered',
    `${doc.party_details.state || store.state} (${doc.party_details.state_code || store.state_code})`,
    item.item_name,
    item.hsn_code,
    item.quantity,
    item.unit,
    item.unit_price.toFixed(2),
    item.discount_amount.toFixed(2),
    item.taxable_value.toFixed(2),
    item.gst_rate_percent,
    item.cgst_amount.toFixed(2),
    item.sgst_amount.toFixed(2),
    item.igst_amount.toFixed(2),
    item.line_total.toFixed(2),
  ]);

  return [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

function detectUnitToken(token: string): RetailUnit {
  const lower = token.toLowerCase();
  if (lower.startsWith('kg')) return 'KG';
  if (lower.startsWith('pk') || lower.startsWith('pac')) return 'PKT';
  if (lower.startsWith('box') || lower.startsWith('bx')) return 'BOX';
  if (lower.startsWith('ltr') || lower.startsWith('lt') || lower === 'l') return 'LTR';
  return 'PCS';
}

export function parseQuickTextBill(rawText: string, store: StoreProfile): GstDocument {
  const today = new Date().toISOString().slice(0, 10);
  const chunks = rawText
    .split(/\r?\n|[,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const items: LineItem[] = chunks.map((line) => {
    let working = line;
    let qty = 1;
    let unit: RetailUnit = 'PCS';
    let price = 0;

    // Match quantity + optional unit like "2kg", "3 pkt", "1.5 ltr"
    const qtyUnitMatch = working.match(
      /(?:^|\s)(\d+(?:\.\d+)?)\s*(kg|kgs|pkt|pkts|packet|packets|box|boxes|ltr|ltrs|lt|l|pcs|pc|nos)?(?:\s|$)/i
    );
    if (qtyUnitMatch && qtyUnitMatch.index !== undefined) {
      const candidateQty = parseFloat(qtyUnitMatch[1]);
      if (qtyUnitMatch[2]) {
        qty = candidateQty > 0 ? candidateQty : 1;
        unit = detectUnitToken(qtyUnitMatch[2]);
        working =
          (working.slice(0, qtyUnitMatch.index) +
            ' ' +
            working.slice(qtyUnitMatch.index + qtyUnitMatch[0].length)).trim();
      } else if (qtyUnitMatch.index === 0) {
        qty = candidateQty > 0 ? candidateQty : 1;
        working = working.slice(qtyUnitMatch[0].length).trim();
      }
    }

    // Match trailing price like "₹120", "rs 120", "@ 45", or last number on line
    const priceMatch = working.match(/(?:₹|rs\.?|@|=|-)?\s*(\d+(?:\.\d+)?)\s*$/i);
    if (priceMatch && priceMatch.index !== undefined) {
      price = parseFloat(priceMatch[1]) || 0;
      working = working.slice(0, priceMatch.index).trim();
    }

    const cleanName = working.replace(/^[-x×*\s]+|[-@₹=\s]+$/g, '').trim() || line;

    return {
      item_name: cleanName,
      hsn_code: '0000',
      quantity: qty,
      unit,
      unit_price: price,
      price_estimated: price === 0,
      discount_amount: 0,
      taxable_value: round2(qty * price),
      gst_rate_percent: 0,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: 0,
      igst_amount: 0,
      line_total: round2(qty * price),
    };
  });

  if (items.length === 0) {
    items.push({
      item_name: 'Retail Item',
      hsn_code: '0000',
      quantity: 1,
      unit: 'PCS',
      unit_price: 0,
      price_estimated: false,
      discount_amount: 0,
      taxable_value: 0,
      gst_rate_percent: 0,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: 0,
      igst_amount: 0,
      line_total: 0,
    });
  }

  return recalculateInvoice({
    document_type: 'COUNTER_ESTIMATE',
    confidence_score: 1,
    needs_manual_review: false,
    review_notes: '',
    party_details: {
      name: 'Cash Customer',
      gstin: null,
      state: store.state,
      state_code: store.state_code,
    },
    invoice_meta: {
      invoice_number: `${store.default_invoice_prefix}-${String(Date.now()).slice(-4)}`,
      invoice_date: today,
      tax_type: 'INTRA_STATE_CGST_SGST',
    },
    line_items: items,
    totals: {
      total_taxable_value: 0,
      total_cgst: 0,
      total_sgst: 0,
      total_igst: 0,
      round_off: 0,
      grand_total: 0,
    },
    tally_prime_mapping: {
      voucher_type: 'Sales',
      party_ledger_name: 'Cash',
      accounting_ledger: 'GST Sales @ 0%',
      cgst_ledger: 'Output CGST',
      sgst_ledger: 'Output SGST',
      igst_ledger: 'Output IGST',
    },
  });
}
