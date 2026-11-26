import re
from typing import List, Dict, Any, Optional, Tuple
from app.services.extractors.base import BaseRateCardExtractor, ExtractedRateItem, ExtractionOutput

KNOWN_CARRIERS = [
    "Nexus Freight & Express", "Nexus Freight", "Nexus Express",
    "National Express Logistics", "National Express",
    "FedEx", "FedEx Express", "FedEx Ground", "FedEx Freight",
    "DHL", "DHL Express", "DHL Global Forwarding", "DHL Freight",
    "UPS", "UPS Supply Chain", "UPS Freight",
    "Maersk", "Maersk Line", "A.P. Moller - Maersk",
    "MSC", "Mediterranean Shipping Company",
    "CMA CGM", "COSCO Shipping", "Hapag-Lloyd", "Evergreen Marine",
    "ONE", "Ocean Network Express", "Yang Ming", "HMM", "ZIM",
    "Kuehne + Nagel", "Kuehne+Nagel", "DB Schenker", "DSV",
    "C.H. Robinson", "CH Robinson", "Expeditors", "Nippon Express",
    "XPO Logistics", "Old Dominion Freight Line", "Estes Express Lines",
    "Saia LTL Freight", "R+L Carriers", "YRC Freight", "ArcBest",
    "Blue Dart", "Delhivery", "Gati", "Safexpress", "V-Trans"
]

KNOWN_SERVICES = sorted([
    "Domestic Surface & Air Express", "Domestic Surface & Air Freight",
    "Surface & Air Express", "Air Express", "Surface", "Surface Express",
    "Priority Overnight", "Standard Overnight", "First Overnight",
    "Express Saver", "2Day AM", "2Day", "Ground", "Home Delivery",
    "International Priority", "International Economy", "Worldwide Express",
    "Standard Freight", "LTL Economy", "LTL Priority", "Full Truckload (FTL)",
    "FCL 20ft", "FCL 40ft", "FCL 40ft HC", "LCL Ocean", "Ocean Standard", "Air Freight Direct",
    "Air Freight Economy", "Next Flight Out", "Door-to-Door", "Port-to-Port", "Airport-to-Airport",
    "FCL Ocean Freight"
], key=len, reverse=True)

METADATA_KEYS = [
    "carrier", "carrier name", "logistics provider", "company",
    "service", "service name", "service type", "service mode", "service level",
    "currency", "curr",
    "validity", "validity dates", "valid from", "valid to", "effective date", "effective from", "expiry date", "valid until", "period",
    "fuel surcharge", "fsc", "baf", "fuel",
    "gst", "tax", "vat", "service tax",
    "dimensional divisor", "volumetric divisor", "dim factor", "dimensional factor", "volumetric factor", "dim divisor",
    "minimum charge", "min charge", "minimum rate", "min rate",
    "handling fee", "handling", "thc", "terminal",
    "cod fee", "cod", "cod processing", "cash on delivery",
    "insurance", "risk cover", "minimum insurance",
    "notes", "note", "terms", "conditions", "terms and conditions", "terms & conditions",
    "commercial rule", "parameter", "remarks"
]

CURRENCY_MAP = {
    "INR": "INR",
    "₹": "INR",
    "RS": "INR",
    "RS.": "INR",
    "RUPEES": "INR",
    "$": "USD",
    "USD": "USD",
    "US$": "USD",
    "€": "EUR",
    "EUR": "EUR",
    "£": "GBP",
    "GBP": "GBP",
    "CAD": "CAD",
    "C$": "CAD",
    "AUD": "AUD",
    "A$": "AUD",
    "SGD": "SGD",
    "S$": "SGD",
    "JPY": "JPY",
    "¥": "JPY",
    "CNY": "CNY"
}

class HeuristicRateCardExtractor(BaseRateCardExtractor):
    def __init__(self, confidence_threshold: float = 80.0):
        self.confidence_threshold = confidence_threshold

    def _is_metadata_row(self, row: List[str]) -> Tuple[bool, Optional[str], Optional[str]]:
        """
        Checks if a row is a key-value metadata row (e.g. ['Carrier', 'MetroShip Logistics', '']).
        Returns (is_metadata, key, value).
        """
        if not row:
            return False, None, None
        non_empty = [str(c).strip() for c in row if c is not None and str(c).strip()]
        if not non_empty:
            return False, None, None

        first_cell = non_empty[0].lower().strip(" :-\t")
        # Check if first cell matches any metadata key
        for mk in METADATA_KEYS:
            if first_cell == mk or first_cell.startswith(mk + ":") or first_cell.startswith(mk + " "):
                val = non_empty[1] if len(non_empty) > 1 else ""
                return True, mk, val

        # Check if first cell has "Key: Value" format
        if ":" in non_empty[0]:
            parts = non_empty[0].split(":", 1)
            k = parts[0].strip().lower()
            for mk in METADATA_KEYS:
                if k == mk:
                    return True, mk, parts[1].strip()

        # If row has <= 3 non-empty cells and any metadata key is in first cell
        if len(non_empty) <= 3:
            for mk in METADATA_KEYS:
                if mk in first_cell:
                    val = non_empty[1] if len(non_empty) > 1 else ""
                    return True, mk, val

        return False, None, None

    def _is_metadata_text(self, text: str) -> bool:
        if not text:
            return False
        t = str(text).lower().strip(" :-\t")
        for mk in METADATA_KEYS:
            if t == mk or t.startswith(mk + ":"):
                return True
        return False

    def _validate_rate_tier(
        self,
        origin: str,
        destination: str,
        w_min: float,
        w_max: Optional[float],
        w_unit: str,
        base_rate: float,
        source_row: List[str]
    ) -> Tuple[bool, Optional[str]]:
        """
        Strict validation layer prior to inserting an item into the Rate Matrix.
        """
        # 1. Reject if source row was a metadata row
        is_meta, meta_k, _ = self._is_metadata_row(source_row)
        if is_meta:
            return False, f"Row is a metadata row ({meta_k})"

        # 2. Origin & Destination validation
        if not origin or not destination:
            return False, "Origin or Destination is empty"

        orig_clean = origin.strip().lower()
        dest_clean = destination.strip().lower()

        if len(orig_clean) < 2 or len(dest_clean) < 2:
            return False, "Origin or Destination too short"

        if orig_clean in ["origin", "null", "none", "n/a", "unknown"]:
            return False, f"Invalid origin placeholder: '{origin}'"
        if dest_clean in ["destination", "null", "none", "n/a", "unknown"]:
            return False, f"Invalid destination placeholder: '{destination}'"

        for mk in METADATA_KEYS:
            if orig_clean == mk or dest_clean == mk:
                return False, f"Origin/Destination cannot be metadata keyword '{mk}'"

        for bad in ["%", "cc/kg", "in3/lb", "base freight", "declared value", "per shipment", "/shipment"]:
            if bad in orig_clean or bad in dest_clean:
                return False, f"Origin/Destination contains metadata value '{bad}'"

        if any(m in orig_clean or m in dest_clean for m in ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]):
            return False, "Origin/Destination contains date string"

        if re.search(r"\b(19|20)\d{2}\b", orig_clean) or re.search(r"\b(19|20)\d{2}\b", dest_clean):
            return False, "Origin/Destination contains year string"

        # 3. Weight slab validation
        if w_min < 0:
            return False, f"Negative minimum weight: {w_min}"
        if w_max is not None and w_min >= w_max:
            return False, f"Invalid weight slab: min ({w_min}) >= max ({w_max})"
        if w_max is not None and w_max > 50000 and w_unit != "cbm":
            return False, f"Unrealistic weight slab: {w_max} {w_unit}"
        if w_min in [2026.0, 2027.0, 2025.0] or (w_max is not None and w_max in [2026.0, 2027.0, 2025.0]):
            return False, "Weight slab contains year string"

        # 4. Base rate validation
        if base_rate is None or base_rate <= 0:
            return False, f"Invalid base rate: {base_rate}"

        return True, None

    def extract(self, raw_text: str, tables: List[List[List[str]]], file_type: str) -> ExtractionOutput:
        if file_type == "json":
            from app.services.parsers.json_parser import JSONParser
            return JSONParser.extract_rate_card(raw_text, tables=tables, confidence_threshold=self.confidence_threshold)

        field_confidences: Dict[str, Any] = {}

        # 1. Extract Currency First
        currency, currency_conf = self._extract_currency(raw_text, tables)
        field_confidences["currency"] = currency_conf

        # 2. Extract Surcharges & Additional Charges Section
        # Parses Fuel Surcharge (FSC), GST, Remote Area, Residential Delivery, ODA, Handling, COD, Insurance
        surcharges = self._extract_surcharges_section(tables, raw_text, currency)
        field_confidences["surcharges"] = surcharges

        # 3. Carrier Name
        carrier_name, carrier_conf = self._extract_carrier(raw_text, tables)
        field_confidences["carrier_name"] = carrier_conf

        # 4. Service Type
        service_type, service_conf = self._extract_service(raw_text, tables)
        field_confidences["service_type"] = service_conf

        # 5. Effective and Expiry Dates
        eff_date, exp_date, dates_conf = self._extract_dates(raw_text, tables)
        field_confidences["effective_date"] = dates_conf[0]
        field_confidences["expiry_date"] = dates_conf[1]

        # 6. Global Fuel Surcharge: use from surcharges section if present
        fsc_pct = None
        fsc_conf = 0.0
        if "fuel_surcharge" in surcharges and surcharges["fuel_surcharge"].get("value") is not None:
            fsc_pct = surcharges["fuel_surcharge"]["value"]
            fsc_conf = 98.0
        else:
            fsc_pct, fsc_conf = self._extract_fsc(raw_text, tables)
        field_confidences["fuel_surcharge_percent"] = fsc_conf

        # 7. Handling Fee: use from surcharges section if present
        handling_fee = None
        handling_conf = 0.0
        if "additional_handling" in surcharges and surcharges["additional_handling"].get("value") is not None:
            handling_fee = surcharges["additional_handling"]["value"]
            handling_conf = 96.0
        else:
            handling_fee, handling_conf = self._extract_handling_fee(raw_text, tables)
        field_confidences["handling_fee"] = handling_conf

        # 8. Minimum Charge
        min_charge, min_conf = self._extract_minimum_charge(raw_text, tables)
        field_confidences["minimum_charge"] = min_conf

        # 9. Dimensional Factor
        dim_factor, dim_conf = self._extract_dimensional_factor(raw_text, tables)
        field_confidences["dimensional_factor"] = dim_conf

        # 10. Extract Rate Items from Tables
        items, pipeline_stats = self._extract_items_from_tables(tables, currency, fsc_pct, handling_fee, min_charge, surcharges, service_type)

        if not items and raw_text:
            text_items = self._extract_items_from_text(raw_text, currency, fsc_pct, handling_fee, min_charge, surcharges, service_type)
            if text_items:
                items = text_items
                pipeline_stats["valid_tiers"] = len(items)

        # 11. Post-processing: If header FSC or Handling was not found in key-value text or surcharges table,
        # derive them from extracted row items if available
        if items:
            item_fscs = [it.fuel_surcharge for it in items if it.fuel_surcharge is not None]
            if fsc_pct is None and item_fscs:
                from collections import Counter
                most_common_fsc = Counter(item_fscs).most_common(1)[0][0]
                fsc_pct = most_common_fsc
                field_confidences["fuel_surcharge_percent"] = 96.0

            item_mins = [it.minimum_charge for it in items if it.minimum_charge is not None]
            if min_charge is None and item_mins:
                min_charge = min(item_mins)
                field_confidences["minimum_charge"] = 95.0

            item_handlings = [it.handling_fee for it in items if it.handling_fee is not None]
            if handling_fee is None and item_handlings:
                handling_fee = min(item_handlings)
                field_confidences["handling_fee"] = 95.0

        # 12. Overall Confidence and Document Status Calculation
        numeric_header_scores = [v for k, v in field_confidences.items() if isinstance(v, (int, float)) and v > 0]
        header_avg = sum(numeric_header_scores) / len(numeric_header_scores) if numeric_header_scores else 70.0

        if items:
            any_needs_review = any(it.needs_review for it in items)
            doc_status = "Needs Review" if any_needs_review else "Extracted"
            item_avg = sum(it.confidence_score for it in items) / len(items)
            overall_confidence = round((header_avg * 0.35) + (item_avg * 0.65), 1)
        else:
            if pipeline_stats.get("has_rate_table_candidate", False):
                doc_status = "Extraction Failed"
                overall_confidence = 0.0
            else:
                doc_status = "No Rate Tiers Detected"
                overall_confidence = 0.0

        # Build informative notes
        surcharge_summary = []
        for s_key, s_val in surcharges.items():
            surcharge_summary.append(f"{s_val.get('charge_name')}: {s_val.get('value')}{s_val.get('unit', '')}")
        notes_str = f"Intelligent Logistics Engine parsed {len(items)} rate items ({currency})."
        if surcharge_summary:
            notes_str += f" Global Surcharges: {', '.join(surcharge_summary)}."

        # Diagnostic logging
        skipped_meta = pipeline_stats.get("skipped_metadata_rows", 0)
        skipped_total = pipeline_stats.get("skipped_rows", 0)
        reasons_summary = ", ".join(f"{k}: {v}" for k, v in pipeline_stats.get("skipped_reasons", {}).items()) or "None"
        try:
            print(f"\n=== EXTRACTION PIPELINE DIAGNOSTICS ===")
            print(f"Detected headers: {pipeline_stats.get('detected_headers', [])}")
            print(f"Raw rows: {pipeline_stats.get('raw_rows', 0)}")
            print(f"Candidate rate rows: {pipeline_stats.get('candidate_rows', 0)}")
            print(f"Valid rate tiers: {len(items)}")
            print(f"Skipped metadata rows: {skipped_meta}")
            print(f"Total skipped rows: {skipped_total}")
            print(f"Reason rows were skipped: {reasons_summary}")
            print(f"Persisted tiers: {len(items)}")
            print(f"API returned tiers: {len(items)}")
            print(f"Document Status: {doc_status}")
            print(f"Overall Confidence: {overall_confidence}%")
            print(f"=======================================\n")
        except Exception:
            pass

        return ExtractionOutput(
            carrier_name=carrier_name,
            service_type=service_type,
            currency=currency,
            effective_date=eff_date,
            expiry_date=exp_date,
            fuel_surcharge_percent=fsc_pct,
            handling_fee=handling_fee,
            minimum_charge=min_charge,
            dimensional_factor=dim_factor,
            overall_confidence=overall_confidence,
            field_confidences=field_confidences,
            items=items,
            extractor_used="heuristic",
            status=doc_status,
            notes=notes_str
        )

    def _extract_surcharges_section(
        self,
        tables: List[List[List[str]]],
        raw_text: str,
        default_curr: str = "INR"
    ) -> Dict[str, Dict[str, Any]]:
        """
        Parses both the tabular 'Surcharges & Additional Charges' section and text blocks.
        Extracts Fuel Surcharge (FSC), GST, Remote Area Surcharge, Residential Delivery,
        ODA / Extended Area, Additional Handling, COD Processing, and Insurance / Risk Cover.
        Preserves charge_name, charge_type, value, unit, basis, minimum, and remarks.
        """
        surcharges: Dict[str, Dict[str, Any]] = {}

        # 1. Search in Tables
        for table in tables:
            if not table or len(table) < 2:
                continue

            h_str = " ".join(table[0]).lower()
            if "origin" in h_str or "destination" in h_str:
                continue

            if any(kw in h_str for kw in ["charge", "surcharge", "basis", "rate", "additional"]):
                col_name, col_basis, col_rate, col_remarks = -1, -1, -1, -1
                for idx, cell in enumerate(table[0]):
                    cl = str(cell).lower().strip()
                    if any(k in cl for k in ["charge", "surcharge", "name", "fee", "field"]) and col_name == -1:
                        col_name = idx
                    elif any(k in cl for k in ["basis", "applies to", "type"]) and col_basis == -1:
                        col_basis = idx
                    elif any(k in cl for k in ["rate", "amount", "fee", "value", "percentage"]) and col_rate == -1:
                        col_rate = idx
                    elif any(k in cl for k in ["remark", "note", "condition", "description"]) and col_remarks == -1:
                        col_remarks = idx

                if col_name >= 0 and col_rate >= 0:
                    for row in table[1:]:
                        if not row or not any(row):
                            continue
                        name = str(row[col_name]).strip() if col_name < len(row) else ""
                        if not name or name.lower() in ["none", "field", "carrier", "service", "currency"]:
                            continue
                        basis = str(row[col_basis]).strip() if col_basis >= 0 and col_basis < len(row) and row[col_basis] is not None else None
                        rate_str = str(row[col_rate]).strip() if col_rate < len(row) and row[col_rate] is not None else ""
                        remarks = str(row[col_remarks]).strip() if col_remarks >= 0 and col_remarks < len(row) and row[col_remarks] is not None else ""

                        # Percentage parsing
                        m_pct = re.search(r"(\d+(?:\.\d+)?)\s*%", rate_str)
                        val = None
                        min_val = None
                        unit = default_curr

                        if m_pct:
                            val = float(m_pct.group(1))
                            chg_type = "percentage"
                            unit = "%"
                        else:
                            clean = re.sub(r"^[n₹$€£Rs\.\s]+", "", rate_str, flags=re.IGNORECASE).replace(",", "")
                            m_num = re.search(r"^(\d+(?:\.\d+)?)$", clean)
                            if m_num:
                                val = float(m_num.group(1))
                                chg_type = "monetary"
                            else:
                                m_fallback = re.search(r"(\d+(?:\.\d+)?)", clean)
                                if m_fallback:
                                    val = float(m_fallback.group(1))
                                    chg_type = "monetary"
                                else:
                                    chg_type = "other"

                        # Extract minimum condition (e.g. "Minimum ₹100", "Minimum n100")
                        m_min = re.search(r"minimum\s*(?:n|₹|Rs\.?|[$€£])?\s*(\d+(?:,\d+)*(?:\.\d+)?)", f"{remarks} {rate_str}", re.IGNORECASE)
                        if m_min:
                            min_val = float(m_min.group(1).replace(",", ""))

                        # Normalize key name
                        nl = name.lower()
                        if "min" in nl and "insurance" in nl:
                            key = "minimum_insurance"
                        elif "fuel" in nl or "fsc" in nl:
                            key = "fuel_surcharge"
                        elif "gst" in nl or "tax" in nl:
                            key = "gst"
                        elif "remote" in nl:
                            key = "remote_area"
                        elif "residential" in nl:
                            key = "residential_delivery"
                        elif "oda" in nl or "extended" in nl:
                            key = "oda_extended_area"
                        elif "handling" in nl:
                            key = "additional_handling"
                        elif "cod" in nl:
                            key = "cod_processing"
                        elif "insurance" in nl:
                            key = "insurance"
                        else:
                            key = re.sub(r"\W+", "_", nl).strip("_")

                        # Infer basis if not explicitly present in table column
                        if not basis:
                            if "declared value" in rate_str.lower():
                                basis = "Declared value"
                            elif "base freight" in rate_str.lower() or "freight" in rate_str.lower():
                                basis = "Base freight"
                            elif "taxable" in rate_str.lower():
                                basis = "Taxable value"
                            elif "shipment" in rate_str.lower():
                                basis = "Per shipment"
                            elif key in ["cod_processing", "residential_delivery", "remote_area", "oda_extended_area", "additional_handling", "minimum_insurance"]:
                                basis = "Per shipment"

                        surcharges[key] = {
                            "charge_name": name,
                            "charge_type": chg_type,
                            "value": val,
                            "unit": unit,
                            "raw_rate": rate_str,
                            "basis": basis,
                            "minimum": min_val,
                            "remarks": remarks or rate_str
                        }

        # 2. Text Search Fallback for Surcharges
        if "fuel_surcharge" not in surcharges:
            m_fsc = re.search(
                r"(?:fuel surcharge|fsc|baf|fuel)[^\n\r\d%]{0,35}(?:base freight[^\n\r\d%]{0,15})?(\d+(?:\.\d+)?)\s*%",
                raw_text,
                re.IGNORECASE
            )
            if m_fsc:
                surcharges["fuel_surcharge"] = {
                    "charge_name": "Fuel Surcharge (FSC)",
                    "charge_type": "percentage",
                    "value": float(m_fsc.group(1)),
                    "unit": "%",
                    "basis": "Base freight",
                    "minimum": None,
                    "remarks": "Extracted from tariff conditions"
                }

        if "gst" not in surcharges:
            m_gst = re.search(
                r"gst[^\n\r\d%]{0,35}(?:taxable value[^\n\r\d%]{0,15})?(\d+(?:\.\d+)?)\s*%",
                raw_text,
                re.IGNORECASE
            )
            if m_gst:
                surcharges["gst"] = {
                    "charge_name": "GST",
                    "charge_type": "percentage",
                    "value": float(m_gst.group(1)),
                    "unit": "%",
                    "basis": "Taxable value",
                    "minimum": None,
                    "remarks": "Statutory tax"
                }

        if "remote_area" not in surcharges:
            m_rem = re.search(
                r"(?:remote area|remote area surcharge)[^\n\r\d]{0,25}(?:n|₹|Rs\.?|[$€£])?\s*(\d+(?:,\d+)?)(?:\s*(?:per shipment|/shipment))?",
                raw_text,
                re.IGNORECASE
            )
            if m_rem:
                surcharges["remote_area"] = {
                    "charge_name": "Remote Area Surcharge",
                    "charge_type": "monetary",
                    "value": float(m_rem.group(1).replace(",", "")),
                    "unit": default_curr,
                    "basis": "Per shipment",
                    "minimum": None,
                    "remarks": "Applicable to remote destinations"
                }

        return surcharges

    def _get_cell_value_for_keys(self, keys: List[str], tables: List[List[List[str]]]) -> Optional[str]:
        """Searches tables for either 'Key: Value' inside a cell, or 'Key' in cell N and 'Value' in cell N+1."""
        for t in tables:
            for row in t[:15]:
                for idx, cell in enumerate(row):
                    cell_clean = cell.strip()
                    for k in keys:
                        # Case 1: Same cell "Key: Value"
                        match = re.search(rf"^{re.escape(k)}[:\s]+(.+)$", cell_clean, re.IGNORECASE)
                        if match:
                            val = match.group(1).strip()
                            if val:
                                return val

                        # Case 2: Key matches cell exactly, value in next cell
                        if re.sub(r"[:\s]", "", cell_clean).lower() == re.sub(r"[:\s]", "", k).lower():
                            if idx + 1 < len(row) and row[idx + 1].strip():
                                return row[idx + 1].strip()
        return None

    def _extract_carrier(self, text: str, tables: List[List[List[str]]]) -> Tuple[Optional[str], float]:
        val = self._get_cell_value_for_keys(["carrier name", "carrier", "logistics provider", "company"], tables)
        if val:
            for c in KNOWN_CARRIERS:
                if c.lower() in val.lower():
                    return c, 98.0
            return val, 90.0

        if not text:
            return "Standard Carrier", 50.0

        # First line company title check: e.g. "NEXUS FREIGHT & EXPRESS" or "NATIONAL EXPRESS LOGISTICS"
        lines = [l.strip() for l in text.splitlines() if l.strip()]
        for line in lines[:4]:
            match = re.search(r"^([A-Z0-9\s&]{3,45}(?:LOGISTICS|FREIGHT|EXPRESS|CARRIERS|CARRIER|TRANSPORT|SHIPPING|LINES))", line)
            if match:
                name = match.group(1).strip()
                formatted = name.title() if name.isupper() else name
                return formatted, 98.0

        # Look in known carriers
        for carrier in KNOWN_CARRIERS:
            pattern = rf"\b{re.escape(carrier)}\b"
            if re.search(pattern, text, re.IGNORECASE):
                first_500 = text[:500]
                conf = 98.0 if re.search(pattern, first_500, re.IGNORECASE) else 90.0
                return carrier, conf

        match = re.search(r"([A-Z][A-Za-z0-9&\s\.\-]{2,25}(?:Freight|Logistics|Express|Transport|Lines|Shipping))", text)
        if match:
            cand = match.group(1).strip()
            if len(cand) > 3 and "\n" not in cand:
                return cand, 80.0

        return "Standard Carrier", 50.0

    def _extract_service(self, text: str, tables: List[List[List[str]]]) -> Tuple[Optional[str], float]:
        val = self._get_cell_value_for_keys(["service mode", "service level"], tables)
        if val and not any(bad in val.lower() for bad in ["weight", "slab", "origin", "rate", "kg", "lb"]):
            for s in KNOWN_SERVICES:
                if s.lower() in val.lower():
                    return s, 98.0
            return val, 90.0

        if not text:
            return "Standard Freight", 50.0

        # Check prominent header line for service name
        match = re.search(
            r"(Domestic Surface & Air Express|Domestic Surface & Air Freight|Surface & Air Express|Surface & Air Freight|Air Express & Surface|Air Express|Surface Freight|Priority Overnight|Standard Freight|FCL Ocean Freight)",
            text,
            re.IGNORECASE
        )
        if match:
            return match.group(1).strip(), 98.0

        for s in KNOWN_SERVICES:
            if re.search(rf"\b{re.escape(s)}\b", text[:800], re.IGNORECASE):
                return s, 92.0

        if "ocean" in text.lower() or "sea" in text.lower() or "fcl" in text.lower() or "container" in text.lower():
            return "FCL Ocean Freight", 85.0
        elif "air" in text.lower():
            return "Air Freight", 85.0
        elif "surface" in text.lower() or "road" in text.lower() or "truck" in text.lower() or "ltl" in text.lower():
            return "Surface Freight", 85.0

        return "Standard Ground", 60.0

    def _extract_currency(self, text: str, tables: List[List[List[str]]]) -> Tuple[str, float]:
        val = self._get_cell_value_for_keys(["currency", "curr"], tables)
        if val:
            clean_val = val.upper().strip()
            for code in ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "JPY", "CNY"]:
                if code in clean_val:
                    return code, 99.0
            for sym, code in CURRENCY_MAP.items():
                if sym in clean_val:
                    return code, 98.0

        if not text:
            return "USD", 50.0

        curr_match = re.search(r"Currency[:\s]+([A-Z]{3}|[₹$€£¥]|(?:INR|USD|EUR|GBP|CAD|AUD))", text, re.IGNORECASE)
        if curr_match:
            found = curr_match.group(1).upper().strip()
            if found in CURRENCY_MAP:
                return CURRENCY_MAP[found], 99.0
            if found in ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "JPY", "CNY"]:
                return found, 99.0

        header_text = text[:1200]
        if "INR" in header_text or "₹" in header_text or "RUPEES" in header_text.upper():
            return "INR", 98.0
        if "EUR" in header_text or "€" in header_text:
            return "EUR", 98.0
        if "GBP" in header_text or "£" in header_text:
            return "GBP", 98.0
        if "CAD" in header_text or "C$" in header_text:
            return "CAD", 95.0
        if "USD" in header_text or "$" in header_text:
            return "USD", 95.0

        return "USD", 65.0

    def _extract_dates(self, text: str, tables: List[List[List[str]]]) -> Tuple[Optional[str], Optional[str], Tuple[float, float]]:
        eff_date, exp_date = None, None
        eff_conf, exp_conf = 0.0, 0.0

        eff_val = self._get_cell_value_for_keys(["effective date", "effective from", "effective", "valid from", "start date", "issue date"], tables)
        if eff_val:
            eff_date = eff_val
            eff_conf = 96.0

        exp_val = self._get_cell_value_for_keys(["expiry date", "valid until", "valid to", "valid through", "expiry", "end date"], tables)
        if exp_val:
            exp_date = exp_val
            exp_conf = 96.0

        date_pattern = r"(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{1,2}[-/][A-Za-z]{3,9}[-/]\d{2,4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})"

        if not eff_date:
            eff_match = re.search(rf"(?:effective(?: from| date)?|valid from|start date|issue date)[:\s]+{date_pattern}", text, re.IGNORECASE)
            if eff_match:
                eff_date = eff_match.group(1).strip()
                eff_conf = 95.0

        if not exp_date:
            exp_match = re.search(rf"(?:valid until|valid to|valid through|expir(?:y|ation)(?: date)?|end date|until|expiry)[:\s]+{date_pattern}", text, re.IGNORECASE)
            if exp_match:
                exp_date = exp_match.group(1).strip()
                exp_conf = 95.0

        if not eff_date:
            dates = re.findall(date_pattern, text[:600])
            if len(dates) >= 2:
                eff_date = dates[0]
                exp_date = dates[1]
                eff_conf, exp_conf = 75.0, 75.0
            elif len(dates) == 1:
                eff_date = dates[0]
                eff_conf = 75.0

        return eff_date, exp_date, (eff_conf, exp_conf)

    def _extract_fsc(self, text: str, tables: List[List[List[str]]]) -> Tuple[Optional[float], float]:
        val = self._get_cell_value_for_keys(["fuel surcharge (baf)", "fuel surcharge", "fsc", "baf", "fuel"], tables)
        if val:
            m = re.search(r"(\d+(?:\.\d+)?)\s*%", val)
            if m:
                return float(m.group(1)), 98.0
            v, _ = self._clean_numeric_rate(val)
            if v is not None:
                return v, 92.0

        match = re.search(r"(?:fuel surcharge|fsc|baf|fuel)[:\s]+(\d+(?:\.\d+)?)\s*%", text, re.IGNORECASE)
        if match:
            return float(match.group(1)), 96.0

        match2 = re.search(r"(\d+(?:\.\d+)?)\s*%\s*(?:fuel surcharge|fsc|fuel)", text, re.IGNORECASE)
        if match2:
            return float(match2.group(1)), 94.0

        return None, 0.0

    def _extract_handling_fee(self, text: str, tables: List[List[List[str]]]) -> Tuple[Optional[float], float]:
        val = self._get_cell_value_for_keys(["terminal handling (thc)", "terminal handling", "thc", "handling fee", "additional handling", "handling", "doc fee"], tables)
        if val:
            v, _ = self._clean_numeric_rate(val)
            if v is not None:
                return v, 96.0

        match = re.search(r"(?:terminal handling|thc|handling fee|additional handling|documentation fee|doc fee)[:\s]+(?:[$€£₹]|USD|EUR|INR)?\s*(\d+(?:\.\d+)?)", text, re.IGNORECASE)
        if match:
            return float(match.group(1)), 90.0
        return None, 0.0

    def _extract_minimum_charge(self, text: str, tables: List[List[List[str]]]) -> Tuple[Optional[float], float]:
        val = self._get_cell_value_for_keys(["minimum charge", "min charge", "min rate", "minimum"], tables)
        if val:
            v, _ = self._clean_numeric_rate(val)
            if v is not None:
                return v, 96.0

        match = re.search(r"(?:minimum(?: charge)?|min\.? charge|min\.? rate|minimum fee)[:\s]+(?:[$€£₹]|USD|EUR|INR)?\s*(\d+(?:\.\d+)?)", text, re.IGNORECASE)
        if match:
            return float(match.group(1)), 92.0
        return None, 0.0

    def _extract_dimensional_factor(self, text: str, tables: List[List[List[str]]]) -> Tuple[Optional[str], float]:
        val = self._get_cell_value_for_keys(["dimensional factor", "dim factor", "volumetric factor"], tables)
        if val:
            return val, 96.0

        match = re.search(r"(?:dim(?:ensional)? factor|dim(?:ensional)? divisor|volumetric divisor|volumetric factor)[:\s]+([0-9]+(?:\s*(?:cc/kg|in3/lb|kg/m3|cm3/g))?)", text, re.IGNORECASE)
        if match:
            return match.group(1).strip(), 90.0

        if "5000" in text:
            return "5000 cc/kg", 88.0
        if "4000" in text:
            return "4000 cc/kg", 88.0
        if "6000" in text:
            return "6000 cc/kg", 85.0
        if "139" in text:
            return "139 in³/lb", 85.0

        return None, 0.0

    def _extract_items_from_tables(
        self,
        tables: List[List[List[str]]],
        default_currency: str,
        fsc: Optional[float],
        handling_fee: Optional[float],
        min_charge: Optional[float],
        surcharges: Dict[str, Dict[str, Any]],
        carrier_service: Optional[str] = None
    ) -> Tuple[List[ExtractedRateItem], Dict[str, Any]]:
        all_items: List[ExtractedRateItem] = []
        item_counter = 0

        # Global surcharge values
        global_fsc = surcharges.get("fuel_surcharge", {}).get("value") if "fuel_surcharge" in surcharges else fsc
        global_handling = surcharges.get("additional_handling", {}).get("value") if "additional_handling" in surcharges else handling_fee
        global_gst = surcharges.get("gst", {}).get("value") if "gst" in surcharges else None

        pipeline_stats: Dict[str, Any] = {
            "detected_headers": [],
            "raw_rows": 0,
            "candidate_rows": 0,
            "valid_tiers": 0,
            "skipped_metadata_rows": 0,
            "skipped_rows": 0,
            "skipped_reasons": {},
            "has_rate_table_candidate": False
        }

        for table in tables:
            if not table or len(table) < 2:
                continue

            pipeline_stats["raw_rows"] += len(table)

            header_idx = -1
            col_map: Dict[str, int] = {}
            weight_matrix_cols: List[Tuple[int, float, Optional[float], str]] = []

            # Identify if this table is a surcharges/conditions table (skip purely surcharge tables)
            h_str_first = " ".join([str(c) for c in table[0] if c]).lower()
            if any(skip_kw in h_str_first for skip_kw in ["charge / surcharge", "parameter", "commercial rule"]):
                continue

            for r_idx, row in enumerate(table[:50]):
                # Skip metadata rows as header candidates
                is_meta, _, _ = self._is_metadata_row(row)
                if is_meta:
                    continue

                row_non_empty = [str(c).strip() for c in row if c is not None and str(c).strip()]
                if not row_non_empty:
                    continue

                row_str = " ".join(row_non_empty).lower()

                # Check if row looks like a header
                header_keywords = [
                    "origin", "dest", "from", "to", "base rate", "rate (", "rate/kg", "price",
                    "freight", "base freight", "basic freight", "freight rate", "tariff", "charge",
                    "route", "lane", "corridor", "sector", "weight", "slab", "port of loading",
                    "pol", "pod", "weight slab", "weight break", "min weight", "max weight",
                    "weight min", "weight max", "weight from", "weight to", "cost", "amount"
                ]

                # Ensure we don't trigger header keyword "to" on date rows
                has_date = any(m in row_str for m in ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]) or bool(re.search(r"\b(19|20)\d{2}\b", row_str))
                if has_date and not any(k in row_str for k in ["origin", "dest", "rate", "freight", "route", "lane", "slab"]):
                    continue

                if any(kw in row_str for kw in header_keywords):
                    temp_col_map = {}
                    temp_matrix_cols = []
                    for c_idx, cell in enumerate(row):
                        c_text = str(cell).lower().strip()
                        if not c_text:
                            continue

                        # Origin column
                        if any(k in c_text for k in ["origin", "pickup", "source", "dispatch", "from city", "orig", "pol", "port of loading", "origin zone"]):
                            if "destination" not in c_text and "dest" not in c_text:
                                temp_col_map["origin"] = c_idx
                        elif c_text == "from":
                            temp_col_map["origin"] = c_idx

                        # Destination column
                        if any(k in c_text for k in ["destination", "delivery", "target", "delivery city", "to city", "pod", "port of discharge", "dest zone"]):
                            temp_col_map["destination"] = c_idx
                        elif c_text in ["dest", "to"]:
                            temp_col_map["destination"] = c_idx

                        # Route / Lane column (combines origin + dest)
                        if any(k in c_text for k in ["route", "lane", "corridor", "sector", "origin - destination", "origin-destination", "from - to", "from-to", "from/to", "origin/destination", "pair", "routing"]):
                            temp_col_map["route"] = c_idx

                        # Service column
                        if any(k in c_text for k in ["service mode", "service level", "service type", "service name", "service"]):
                            temp_col_map["service"] = c_idx
                        elif c_text in ["mode", "product"]:
                            temp_col_map["service"] = c_idx

                        # Base Rate column
                        rate_matches = [
                            "base rate", "rate (", "rate/kg", "rate / kg", "price", "base freight", "basic freight",
                            "freight rate", "slab rate", "per kg rate", "per kg", "base_rate", "standard rate",
                            "flat rate", "unit rate", "rate (eur)", "rate (usd)", "rate (inr)", "rate ($)", "rate (€)", "rate (₹)"
                        ]
                        if any(k in c_text for k in rate_matches) or c_text in ["rate", "freight", "tariff", "base charge", "net rate", "amount", "cost"]:
                            if not any(bad in c_text for bad in ["min", "weight", "transit", "fuel", "fsc", "gst", "divisor", "dim"]):
                                if "rate" not in temp_col_map:
                                    temp_col_map["rate"] = c_idx

                        # Single Weight slab column
                        if any(k in c_text for k in ["weight slab", "weight break", "weight range", "weight category", "kg slab", "slab", "weight tier"]):
                            if "weight" not in temp_col_map and not any(wb in c_text for wb in ["0-", "5-", "10-", "+"]):
                                temp_col_map["weight"] = c_idx

                        # Separate Weight Min / Max columns
                        if any(k in c_text for k in ["weight min", "min weight", "min wt", "min (kg)", "from kg", "weight from", "from weight", "start weight", "min_weight"]):
                            temp_col_map["weight_min"] = c_idx
                        elif any(k in c_text for k in ["weight max", "max weight", "max wt", "max (kg)", "to kg", "weight to", "to weight", "end weight", "max_weight"]):
                            temp_col_map["weight_max"] = c_idx
                        elif any(k in c_text for k in ["weight unit", "uom"]):
                            temp_col_map["weight_unit"] = c_idx

                        # Surcharges / Fees / Transit
                        if any(k in c_text for k in ["fuel surcharge", "fuel", "fsc", "baf"]):
                            temp_col_map["fuel_surcharge"] = c_idx
                        elif any(k in c_text for k in ["handling", "thc", "doc fee", "terminal"]):
                            temp_col_map["handling_fee"] = c_idx
                        elif any(k in c_text for k in ["min charge", "minimum charge", "min (", "min rate", "minimum"]):
                            temp_col_map["min_charge"] = c_idx
                        elif any(k in c_text for k in ["transit", "tt", "transit time", "days", "lead time", "tat"]):
                            temp_col_map["transit"] = c_idx
                        elif any(k in c_text for k in ["gst", "service tax"]):
                            temp_col_map["gst"] = c_idx
                        elif any(k in c_text for k in ["cod", "cash on delivery"]):
                            temp_col_map["cod"] = c_idx
                        elif any(k in c_text for k in ["remote area", "remote"]):
                            temp_col_map["remote_area"] = c_idx
                        elif any(k in c_text for k in ["oda", "extended area", "out of delivery"]):
                            temp_col_map["oda"] = c_idx

                        wb_match = self._parse_weight_header(cell)
                        if wb_match:
                            w_min, w_max, w_unit = wb_match
                            temp_matrix_cols.append((c_idx, w_min, w_max, w_unit))

                    has_lane = ("origin" in temp_col_map or "destination" in temp_col_map or "route" in temp_col_map)
                    has_rates_or_slabs = (temp_matrix_cols or "rate" in temp_col_map or ("weight_min" in temp_col_map and "weight_max" in temp_col_map))

                    if has_lane and has_rates_or_slabs:
                        header_idx = r_idx
                        col_map = temp_col_map
                        weight_matrix_cols = temp_matrix_cols
                        pipeline_stats["detected_headers"] = [str(c).strip() for c in row if c is not None and str(c).strip()]
                        pipeline_stats["has_rate_table_candidate"] = True
                        break

            if header_idx == -1:
                # Check if any row in this table looks like a rate row (origin, dest, number) to flag candidate
                for row in table[:15]:
                    non_empty = [str(c).strip() for c in row if c is not None and str(c).strip()]
                    if len(non_empty) >= 3 and any(re.search(r"^\d+(?:\.\d+)?$", c) for c in non_empty):
                        pipeline_stats["has_rate_table_candidate"] = True
                continue

            # Case A: Matrix Table (Weight slabs are column headers)
            if weight_matrix_cols and ("origin" in col_map or "destination" in col_map or "route" in col_map):
                transit_col = col_map.get("transit")
                service_col = col_map.get("service")
                fsc_col = col_map.get("fuel_surcharge")
                route_col = col_map.get("route")

                last_origin = ""
                last_dest = ""

                for row_idx in range(header_idx + 1, len(table)):
                    row = table[row_idx]
                    if not row or not any(row):
                        continue

                    # Skip metadata rows interspersed in table
                    is_meta, meta_k, _ = self._is_metadata_row(row)
                    if is_meta:
                        pipeline_stats["skipped_metadata_rows"] += 1
                        pipeline_stats["skipped_rows"] += 1
                        reason = f"Metadata row ({meta_k})"
                        pipeline_stats["skipped_reasons"][reason] = pipeline_stats["skipped_reasons"].get(reason, 0) + 1
                        continue

                    origin_val = ""
                    dest_val = ""

                    if route_col is not None and route_col < len(row):
                        route_str = str(row[route_col]).strip()
                        if any(sep in route_str for sep in ["->", " to ", "-", "–", "—", "→"]):
                            parts = re.split(r"->|\sto\s|[-–—→]", route_str, maxsplit=1)
                            if len(parts) == 2:
                                origin_val = parts[0].strip()
                                dest_val = parts[1].strip()
                        else:
                            origin_val = route_str

                    if not origin_val and "origin" in col_map and col_map["origin"] < len(row):
                        origin_val = str(row[col_map["origin"]]).strip()
                    if not dest_val and "destination" in col_map and col_map["destination"] < len(row):
                        dest_val = str(row[col_map["destination"]]).strip()

                    # Forward fill origin & dest
                    if origin_val:
                        last_origin = origin_val
                    else:
                        origin_val = last_origin

                    if dest_val:
                        last_dest = dest_val
                    else:
                        dest_val = last_dest

                    transit_val = str(row[transit_col]).strip() if transit_col is not None and transit_col < len(row) and row[transit_col] else None
                    service_val = str(row[service_col]).strip() if service_col is not None and service_col < len(row) and row[service_col] else (carrier_service or "Standard")

                    # Row-specific FSC override or global FSC
                    row_fsc = global_fsc
                    if fsc_col is not None and fsc_col < len(row):
                        parsed_fsc, _ = self._clean_numeric_rate(row[fsc_col])
                        if parsed_fsc is not None:
                            row_fsc = parsed_fsc

                    for c_idx, w_min, w_max, w_unit in weight_matrix_cols:
                        if c_idx < len(row):
                            rate_text = str(row[c_idx]).strip()
                            pipeline_stats["candidate_rows"] += 1

                            rate_val, rate_clean_conf = self._clean_numeric_rate(rate_text)
                            if rate_val is None or rate_val <= 0:
                                pipeline_stats["skipped_rows"] += 1
                                reason = f"Invalid/missing matrix rate in cell ({rate_text})"
                                pipeline_stats["skipped_reasons"][reason] = pipeline_stats["skipped_reasons"].get(reason, 0) + 1
                                continue

                            # Validate rate tier
                            is_valid, reject_reason = self._validate_rate_tier(
                                origin=origin_val,
                                destination=dest_val,
                                w_min=w_min,
                                w_max=w_max,
                                w_unit=w_unit,
                                base_rate=rate_val,
                                source_row=row
                            )
                            if not is_valid:
                                pipeline_stats["skipped_rows"] += 1
                                pipeline_stats["skipped_reasons"][reject_reason] = pipeline_stats["skipped_reasons"].get(reject_reason, 0) + 1
                                continue

                            has_origin = len(origin_val) >= 3
                            has_dest = len(dest_val) >= 3
                            has_fsc = row_fsc is not None
                            has_gst = global_gst is not None

                            field_conf = {
                                "origin": 98.0 if has_origin else 45.0,
                                "destination": 98.0 if has_dest else 45.0,
                                "service": 97.0 if service_val != "Standard" else 80.0,
                                "base_rate": rate_clean_conf,
                                "weight": 96.0 if w_max is not None else 82.0,
                                "fuel_surcharge": 98.0 if has_fsc else 0.0,
                                "gst": 97.0 if has_gst else 50.0
                            }

                            weighted_score = (
                                field_conf["origin"] * 0.22 +
                                field_conf["destination"] * 0.22 +
                                field_conf["base_rate"] * 0.24 +
                                field_conf["weight"] * 0.10 +
                                field_conf["service"] * 0.06 +
                                field_conf["fuel_surcharge"] * 0.10 +
                                field_conf["gst"] * 0.06
                            )
                            avg_conf = round(min(100.0, max(10.0, weighted_score)), 1)
                            needs_rev = avg_conf < self.confidence_threshold or not has_origin or not has_dest or rate_clean_conf < self.confidence_threshold

                            # Weight slab formatted string
                            if w_max is not None:
                                slab_str = f"{w_min:g} - {w_max:g} {w_unit}"
                            else:
                                slab_str = f">{w_min:g} {w_unit}"

                            item_additional = {
                                "gst": surcharges.get("gst"),
                                "gst_percent": global_gst,
                                "remote_area": surcharges.get("remote_area"),
                                "residential_delivery": surcharges.get("residential_delivery"),
                                "oda_extended_area": surcharges.get("oda_extended_area"),
                                "additional_handling": surcharges.get("additional_handling"),
                                "cod_processing": surcharges.get("cod_processing"),
                                "insurance": surcharges.get("insurance"),
                                "surcharges": surcharges
                            }

                            # Row-level ODA column if present in table
                            if "oda" in col_map and col_map["oda"] < len(row):
                                oda_val, _ = self._clean_numeric_rate(row[col_map["oda"]])
                                if oda_val is not None:
                                    item_additional["oda"] = oda_val

                            item = ExtractedRateItem(
                                origin=origin_val,
                                destination=dest_val,
                                service=service_val,
                                weight_slab=slab_str,
                                base_rate=rate_val,
                                fuel_surcharge=row_fsc,
                                gst=global_gst,
                                confidence=avg_conf,
                                extraction_status="Needs Review" if needs_rev else "Extracted",
                                weight_min=w_min,
                                weight_max=w_max,
                                weight_unit=w_unit,
                                rate_type=service_val,
                                currency=default_currency,
                                transit_time=transit_val,
                                handling_fee=global_handling,
                                minimum_charge=min_charge,
                                additional_fees=item_additional,
                                confidence_score=avg_conf,
                                field_confidence=field_conf,
                                needs_review=needs_rev,
                                order_index=item_counter
                            )
                            all_items.append(item)
                            item_counter += 1
                            pipeline_stats["valid_tiers"] += 1
                continue

            # Case B: Standard Row-based Table
            last_origin = ""
            last_dest = ""
            last_service = carrier_service or "Standard"

            for row_idx in range(header_idx + 1, len(table)):
                row = table[row_idx]
                if not row or not any(row):
                    continue

                pipeline_stats["candidate_rows"] += 1

                # Check if row is metadata row
                is_meta, meta_k, _ = self._is_metadata_row(row)
                if is_meta:
                    pipeline_stats["skipped_metadata_rows"] += 1
                    pipeline_stats["skipped_rows"] += 1
                    reason = f"Metadata row ({meta_k})"
                    pipeline_stats["skipped_reasons"][reason] = pipeline_stats["skipped_reasons"].get(reason, 0) + 1
                    continue

                # Skip header repeated rows
                if any(k in " ".join([str(c) for c in row if c]).lower() for k in ["origin", "destination", "base rate", "weight slab"]):
                    pipeline_stats["skipped_rows"] += 1
                    continue

                origin_val = ""
                dest_val = ""
                service_val = None
                rate_val = 0.0
                rate_conf = 85.0
                w_min = 0.0
                w_max = None
                w_unit = "kg"
                transit_val = None
                row_fsc = global_fsc
                row_handling = global_handling
                row_min_charge = min_charge
                row_gst = global_gst
                raw_slab_str = None

                # Route / Lane column
                if "route" in col_map and col_map["route"] < len(row):
                    route_str = str(row[col_map["route"]]).strip()
                    if any(sep in route_str for sep in ["->", " to ", "-", "–", "—", "→"]):
                        parts = re.split(r"->|\sto\s|[-–—→]", route_str, maxsplit=1)
                        if len(parts) == 2:
                            origin_val = parts[0].strip()
                            dest_val = parts[1].strip()
                    else:
                        origin_val = route_str

                if not origin_val and "origin" in col_map and col_map["origin"] < len(row):
                    origin_val = str(row[col_map["origin"]]).strip()
                if not dest_val and "destination" in col_map and col_map["destination"] < len(row):
                    dest_val = str(row[col_map["destination"]]).strip()
                if "service" in col_map and col_map["service"] < len(row):
                    service_val = str(row[col_map["service"]]).strip()

                if origin_val and not dest_val and any(sep in origin_val for sep in ["->", " to ", "-", "–", "—", "→"]):
                    parts = re.split(r"->|\sto\s|[-–—→]", origin_val, maxsplit=1)
                    if len(parts) == 2:
                        origin_val = parts[0].strip()
                        dest_val = parts[1].strip()

                # Forward-filling for blank / repeated origin, destination, service
                if origin_val:
                    last_origin = origin_val
                else:
                    origin_val = last_origin

                if dest_val:
                    last_dest = dest_val
                else:
                    dest_val = last_dest

                if service_val:
                    last_service = service_val
                else:
                    service_val = last_service

                # Rate
                if "rate" in col_map and col_map["rate"] < len(row):
                    parsed_rate, r_conf = self._clean_numeric_rate(row[col_map["rate"]])
                    if parsed_rate is not None:
                        rate_val = parsed_rate
                        rate_conf = r_conf
                else:
                    for cell in row:
                        parsed_rate, r_conf = self._clean_numeric_rate(cell)
                        if parsed_rate is not None and parsed_rate > 0:
                            rate_val = parsed_rate
                            rate_conf = r_conf
                            break

                # Separate Weight Min / Max columns
                if "weight_min" in col_map and "weight_max" in col_map and col_map["weight_min"] < len(row) and col_map["weight_max"] < len(row):
                    c_min, _ = self._clean_numeric_rate(row[col_map["weight_min"]])
                    c_max, _ = self._clean_numeric_rate(row[col_map["weight_max"]])
                    if c_min is not None:
                        w_min = c_min
                    if c_max is not None:
                        w_max = c_max
                    if "weight_unit" in col_map and col_map["weight_unit"] < len(row):
                        u_str = str(row[col_map["weight_unit"]]).strip().lower()
                        if u_str in ["kg", "kgs", "lbs", "lb", "ton", "cbm"]:
                            w_unit = u_str
                # Single Weight column
                elif "weight" in col_map and col_map["weight"] < len(row):
                    raw_slab_str = str(row[col_map["weight"]]).strip()
                    wb = self._parse_weight_header(raw_slab_str)
                    if wb:
                        w_min, w_max, w_unit = wb

                # Fuel Surcharge column (e.g. "18%", "15%")
                if "fuel_surcharge" in col_map and col_map["fuel_surcharge"] < len(row):
                    fsc_text = str(row[col_map["fuel_surcharge"]]).strip()
                    m = re.search(r"(\d+(?:\.\d+)?)\s*%", fsc_text)
                    if m:
                        row_fsc = float(m.group(1))
                    else:
                        clean_f, _ = self._clean_numeric_rate(fsc_text)
                        if clean_f is not None:
                            row_fsc = clean_f

                # Handling Fee column
                if "handling_fee" in col_map and col_map["handling_fee"] < len(row):
                    h_val, _ = self._clean_numeric_rate(row[col_map["handling_fee"]])
                    if h_val is not None:
                        row_handling = h_val

                # Min charge column
                if "min_charge" in col_map and col_map["min_charge"] < len(row):
                    mc, _ = self._clean_numeric_rate(row[col_map["min_charge"]])
                    if mc is not None:
                        row_min_charge = mc

                # GST column
                if "gst" in col_map and col_map["gst"] < len(row):
                    gst_text = str(row[col_map["gst"]]).strip()
                    m_gst = re.search(r"(\d+(?:\.\d+)?)\s*%", gst_text)
                    if m_gst:
                        row_gst = float(m_gst.group(1))
                    else:
                        clean_gst, _ = self._clean_numeric_rate(gst_text)
                        if clean_gst is not None:
                            row_gst = clean_gst

                # Transit time
                if "transit" in col_map and col_map["transit"] < len(row):
                    transit_val = str(row[col_map["transit"]]).strip()

                # Validate candidate rate tier
                is_valid, reject_reason = self._validate_rate_tier(
                    origin=origin_val,
                    destination=dest_val,
                    w_min=w_min,
                    w_max=w_max,
                    w_unit=w_unit,
                    base_rate=rate_val,
                    source_row=row
                )
                if not is_valid:
                    pipeline_stats["skipped_rows"] += 1
                    pipeline_stats["skipped_reasons"][reject_reason] = pipeline_stats["skipped_reasons"].get(reject_reason, 0) + 1
                    continue

                has_origin = len(origin_val) >= 3
                has_dest = len(dest_val) >= 3
                has_fsc = row_fsc is not None
                has_gst = row_gst is not None

                field_conf = {
                    "origin": 98.0 if has_origin else 45.0,
                    "destination": 98.0 if has_dest else 45.0,
                    "service": 97.0 if service_val else 75.0,
                    "base_rate": rate_conf,
                    "weight": 96.0 if w_max is not None else 80.0,
                    "fuel_surcharge": 98.0 if has_fsc else 0.0,
                    "gst": 97.0 if has_gst else 50.0
                }

                weighted_score = (
                    field_conf["origin"] * 0.22 +
                    field_conf["destination"] * 0.22 +
                    field_conf["base_rate"] * 0.24 +
                    field_conf["weight"] * 0.10 +
                    field_conf["service"] * 0.06 +
                    field_conf["fuel_surcharge"] * 0.10 +
                    field_conf["gst"] * 0.06
                )
                avg_conf = round(min(100.0, max(10.0, weighted_score)), 1)
                needs_rev = avg_conf < self.confidence_threshold or not has_origin or not has_dest or rate_conf < self.confidence_threshold

                # Formatted weight slab
                if raw_slab_str and "-" in raw_slab_str:
                    slab_str = re.sub(r"\s*-\s*", " - ", raw_slab_str)
                elif w_max is not None:
                    slab_str = f"{w_min:g} - {w_max:g} {w_unit}"
                else:
                    slab_str = f">{w_min:g} {w_unit}" if w_min > 0 else f"All ({w_unit})"

                item_additional = {
                    "gst": surcharges.get("gst"),
                    "gst_percent": row_gst,
                    "remote_area": surcharges.get("remote_area"),
                    "residential_delivery": surcharges.get("residential_delivery"),
                    "oda_extended_area": surcharges.get("oda_extended_area"),
                    "additional_handling": surcharges.get("additional_handling"),
                    "cod_processing": surcharges.get("cod_processing"),
                    "insurance": surcharges.get("insurance"),
                    "surcharges": surcharges
                }

                # Row-level accessorials (e.g. COD, Remote Area, ODA in MetroShip)
                if "cod" in col_map and col_map["cod"] < len(row):
                    cod_val, _ = self._clean_numeric_rate(row[col_map["cod"]])
                    if cod_val is not None:
                        item_additional["cod"] = cod_val
                if "remote_area" in col_map and col_map["remote_area"] < len(row):
                    rem_val, _ = self._clean_numeric_rate(row[col_map["remote_area"]])
                    if rem_val is not None:
                        item_additional["remote_area"] = rem_val
                if "oda" in col_map and col_map["oda"] < len(row):
                    oda_val, _ = self._clean_numeric_rate(row[col_map["oda"]])
                    if oda_val is not None:
                        item_additional["oda"] = oda_val

                item = ExtractedRateItem(
                    origin=origin_val or "Origin Zone",
                    destination=dest_val or "Destination Zone",
                    service=service_val or carrier_service or "Standard",
                    weight_slab=slab_str,
                    base_rate=rate_val,
                    fuel_surcharge=row_fsc,
                    gst=row_gst,
                    confidence=avg_conf,
                    extraction_status="Needs Review" if needs_rev else "Extracted",
                    weight_min=w_min,
                    weight_max=w_max,
                    weight_unit=w_unit,
                    rate_type=service_val or ("per_kg" if w_unit == "kg" else "flat"),
                    currency=default_currency,
                    transit_time=transit_val,
                    handling_fee=row_handling,
                    minimum_charge=row_min_charge,
                    additional_fees=item_additional,
                    confidence_score=avg_conf,
                    field_confidence=field_conf,
                    needs_review=needs_rev,
                    order_index=item_counter
                )
                all_items.append(item)
                item_counter += 1
                pipeline_stats["valid_tiers"] += 1

        return all_items, pipeline_stats

    def _extract_items_from_text(
        self,
        text: str,
        default_currency: str,
        fsc: Optional[float],
        handling_fee: Optional[float],
        min_charge: Optional[float],
        surcharges: Dict[str, Dict[str, Any]],
        carrier_service: Optional[str] = None
    ) -> List[ExtractedRateItem]:
        items: List[ExtractedRateItem] = []
        lines = [l.strip() for l in text.splitlines() if l.strip()]
        item_counter = 0

        global_fsc = surcharges.get("fuel_surcharge", {}).get("value") if "fuel_surcharge" in surcharges else fsc
        global_handling = surcharges.get("additional_handling", {}).get("value") if "additional_handling" in surcharges else handling_fee
        global_gst = surcharges.get("gst", {}).get("value") if "gst" in surcharges else None

        for line in lines:
            match = re.search(
                r"([A-Za-z\s,\.\(\)]+)\s+(?:to|->|-|–|→)\s+([A-Za-z\s,\.\(\)]+)\s+(?:[:=]|\.\.\.)?\s*(?:[$€£₹]|USD|EUR|INR)?\s*(\d+(?:\.\d{2})?)",
                line,
                re.IGNORECASE
            )
            if match:
                orig = match.group(1).strip()
                dest = match.group(2).strip()
                try:
                    rate = float(match.group(3))
                    field_conf = {
                        "origin": 88.0 if len(orig) >= 3 else 50.0,
                        "destination": 88.0 if len(dest) >= 3 else 50.0,
                        "service": 90.0 if carrier_service else 60.0,
                        "base_rate": 90.0,
                        "weight": 60.0,
                        "fuel_surcharge": 95.0 if global_fsc is not None else 0.0,
                        "gst": 95.0 if global_gst is not None else 0.0
                    }
                    avg_conf = round(sum(field_conf.values()) / len(field_conf), 1)

                    item = ExtractedRateItem(
                        origin=orig,
                        destination=dest,
                        service=carrier_service or "Standard",
                        weight_slab="Standard Weight",
                        base_rate=rate,
                        fuel_surcharge=global_fsc,
                        gst=global_gst,
                        confidence=avg_conf,
                        extraction_status="Needs Review" if avg_conf < self.confidence_threshold else "Extracted",
                        weight_min=0.0,
                        weight_max=None,
                        weight_unit="kg",
                        rate_type="flat",
                        currency=default_currency,
                        handling_fee=global_handling,
                        minimum_charge=min_charge,
                        additional_fees={"surcharges": surcharges, "gst_percent": global_gst},
                        confidence_score=avg_conf,
                        field_confidence=field_conf,
                        needs_review=avg_conf < self.confidence_threshold,
                        order_index=item_counter
                    )
                    items.append(item)
                    item_counter += 1
                except ValueError:
                    continue

        return items

    def _clean_numeric_rate(self, text: str) -> Tuple[Optional[float], float]:
        if text is None:
            return None, 0.0

        s = str(text).strip()
        if not s:
            return None, 0.0

        sl = s.lower()

        # Prohibit percentages: a percentage is a surcharge or tax, NOT a base freight rate
        if "%" in s or "percent" in sl:
            return None, 0.0

        # Prohibit dimensional divisors
        if any(u in sl for u in ["cc/kg", "in3/lb", "in³/lb", "m3", "cm3", "cbm/kg"]):
            return None, 0.0

        # Prohibit dates
        if any(m in sl for m in ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]):
            return None, 0.0
        if re.search(r"\b(19|20)\d{2}\b", sl):
            return None, 0.0

        # Prohibit metadata phrases
        if any(p in sl for p in ["of base freight", "per shipment", "/shipment", "declared value", "taxable", "standard"]):
            return None, 0.0

        # Strip font artifact 'n' when before digits (e.g. n250, n1,420, n410)
        s_clean = re.sub(r"^[n\ufffd\?]+(?=\d)", "", s)

        # Handle decimal commas before stripping commas (e.g. "85,50" -> "85.50", "1.250,50" -> "1250.50")
        if re.search(r"^\s*[$€£₹]?[+-]?\d{1,3}(?:\.\d{3})+,\d{1,2}\s*$", s_clean):
            s_clean = s_clean.replace(".", "").replace(",", ".")
        elif re.search(r"^\s*[$€£₹]?[+-]?\d+,\d{1,2}\s*$", s_clean):
            s_clean = s_clean.replace(",", ".")

        # Remove currency symbols, commas, codes, and artifact symbols
        cleaned = re.sub(r"[$€£₹\s,]|USD|EUR|GBP|INR|CAD|AUD|\(n\)", "", s_clean, flags=re.IGNORECASE)
        match = re.search(r"^(\d+(?:\.\d+)?)$", cleaned)
        if match:
            try:
                val = float(match.group(1))
                if val > 0:
                    return val, 99.0
            except ValueError:
                pass

        match = re.search(r"^(\d+(?:\.\d{1,2})?)", cleaned)
        if match:
            try:
                val = float(match.group(1))
                if val > 0:
                    return val, 85.0
            except ValueError:
                pass

        return None, 0.0

    def _parse_weight_header(self, text: str) -> Optional[Tuple[float, Optional[float], str]]:
        if not text:
            return None

        t = str(text).lower().strip()

        # Prohibit dates and date-like strings
        if any(m in t for m in ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]):
            return None
        if re.search(r"\b(19|20)\d{2}\b", t):  # 4-digit years like 2026, 2027
            return None
        if re.search(r"\d{1,2}[-/]\d{1,2}[-/]\d{2,4}", t):
            return None

        # Prohibit percentages
        if "%" in t:
            return None

        # Prohibit currency
        if any(c in t for c in ["₹", "$", "€", "£", "inr", "usd", "eur", "gbp"]):
            return None

        # Prohibit dimensional divisor units
        if any(u in t for u in ["cc/kg", "in3/lb", "in³/lb", "m3", "cm3", "cbm/kg"]):
            return None

        # Prohibit metadata keywords
        if self._is_metadata_text(t):
            return None

        # Normalize decimal commas in weight headers (e.g. "0,5" -> "0.5")
        t = re.sub(r"(\d+),(\d+)", r"\1.\2", t)

        unit = "lbs" if ("lb" in t or "pound" in t) else ("ton" if "ton" in t else ("cbm" if "cbm" in t else "kg"))

        # Range pattern: e.g. "0-0.5 kg", "0.5-1 kg", "1-2 kg", "0–0.5 kg", "0 to 5", "0\ufffd0.5 kg", "0 - 0.5"
        range_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:-|to|–|—|\ufffd)\s*(\d+(?:\.\d+)?)", t)
        if range_match:
            try:
                w_min = float(range_match.group(1))
                w_max = float(range_match.group(2))
                # Validate range: w_min must be strictly less than w_max
                if w_min >= w_max:
                    return None
                # Validate realistic max weight
                if w_max > 100000 and unit != "cbm":
                    return None
                return w_min, w_max, unit
            except ValueError:
                pass

        plus_match = re.search(r"(?:\+|>\s*|over\s*)(\d+(?:\.\d+)?)", t)
        if plus_match:
            try:
                w_min = float(plus_match.group(1))
                if w_min < 100000 or unit == "cbm":
                    return w_min, None, unit
            except ValueError:
                pass

        plus_match2 = re.search(r"(\d+(?:\.\d+)?)\s*\+", t)
        if plus_match2:
            try:
                w_min = float(plus_match2.group(1))
                if w_min < 100000 or unit == "cbm":
                    return w_min, None, unit
            except ValueError:
                pass

        max_match = re.search(r"(?:up to|<|\bunder\b)\s*(\d+(?:\.\d+)?)", t)
        if max_match:
            try:
                w_max = float(max_match.group(1))
                if 0 < w_max <= 50000 or unit == "cbm":
                    return 0.0, w_max, unit
            except ValueError:
                pass

        # Standalone weight e.g. "0.5 kg", "1 kg"
        single_match = re.search(r"^(\d+(?:\.\d+)?)\s*(?:kg|kgs|lbs|lb|ton|cbm)$", t)
        if single_match:
            try:
                w_val = float(single_match.group(1))
                return 0.0, w_val, unit
            except ValueError:
                pass

        return None
