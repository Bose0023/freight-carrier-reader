import io
import json
import os
import re
import tempfile
from pathlib import Path
from typing import Dict, Any, List, Union, Optional, Tuple

from app.services.extractors.base import ExtractedRateItem, ExtractionOutput

CURRENCY_MAP = {
    "INR": "INR", "₹": "INR", "RS": "INR", "RS.": "INR", "RUPEES": "INR",
    "$": "USD", "USD": "USD", "US$": "USD",
    "€": "EUR", "EUR": "EUR",
    "£": "GBP", "GBP": "GBP",
    "CAD": "CAD", "C$": "CAD",
    "AUD": "AUD", "A$": "AUD",
    "SGD": "SGD", "S$": "SGD",
    "JPY": "JPY", "¥": "JPY",
    "CNY": "CNY"
}

class JSONParser:
    @staticmethod
    def parse(file_path: Union[str, Path, bytes, io.BytesIO]) -> Dict[str, Any]:
        """
        Parses JSON rate card documents.
        Returns raw_text, tables, data, and file_name.
        """
        temp_file = None
        if isinstance(file_path, (bytes, io.BytesIO)):
            raw_bytes = file_path if isinstance(file_path, bytes) else file_path.getvalue()
            temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".json")
            temp_file.write(raw_bytes)
            temp_file.flush()
            temp_file.close()
            target_path = Path(temp_file.name)
        else:
            target_path = Path(file_path)

        if not target_path.exists():
            raise FileNotFoundError(f"File not found: {target_path}")

        try:
            content = None
            encodings = ["utf-8-sig", "utf-8", "latin-1"]
            for enc in encodings:
                try:
                    with open(target_path, "r", encoding=enc) as f:
                        content = f.read()
                        break
                except (UnicodeDecodeError, Exception):
                    continue

            if content is None:
                raise ValueError("Unable to read JSON file with supported encodings.")

            try:
                data = json.loads(content)
            except json.JSONDecodeError as e:
                raise ValueError(f"Malformed JSON syntax: {e}")

            # Generate formatted textual representation for Document Inspector tab
            text_lines = []
            text_lines.append(f"=== JSON RATE CARD DOCUMENT: {target_path.name} ===")
            text_lines.append("")

            # Extract rate card to build tables and preview
            extracted = JSONParser.extract_rate_card(data, filename=target_path.name)

            if extracted.carrier_name:
                text_lines.append(f"Carrier: {extracted.carrier_name}")
            if extracted.service_type:
                text_lines.append(f"Service Level: {extracted.service_type}")
            if extracted.currency:
                text_lines.append(f"Currency: {extracted.currency}")
            if extracted.effective_date:
                text_lines.append(f"Effective Date: {extracted.effective_date}")
            if extracted.expiry_date:
                text_lines.append(f"Expiry Date: {extracted.expiry_date}")
            if extracted.fuel_surcharge_percent is not None:
                text_lines.append(f"Fuel Surcharge: {extracted.fuel_surcharge_percent}%")
            if extracted.handling_fee is not None:
                text_lines.append(f"Handling Fee: {extracted.handling_fee}")
            if extracted.minimum_charge is not None:
                text_lines.append(f"Minimum Charge: {extracted.minimum_charge}")
            if extracted.dimensional_factor:
                text_lines.append(f"Dimensional Factor: {extracted.dimensional_factor}")

            text_lines.append("")
            text_lines.append(f"--- Extracted Rate Tiers ({len(extracted.items)}) ---")

            # Build 2D tables for compatibility
            tables = []
            tier_rows = [["Origin", "Destination", "Service", "Weight Slab", "Base Rate", "Currency", "FSC %", "GST %"]]
            for it in extracted.items:
                slab_str = it.weight_slab or (f"{it.weight_min:g} - {it.weight_max:g} {it.weight_unit}" if it.weight_max else f">{it.weight_min:g} {it.weight_unit}")
                tier_rows.append([
                    it.origin or "",
                    it.destination or "",
                    it.service or extracted.service_type or "Standard",
                    slab_str,
                    f"{it.base_rate:.2f}",
                    it.currency or extracted.currency or "USD",
                    f"{it.fuel_surcharge:g}%" if it.fuel_surcharge is not None else "—",
                    f"{it.gst:g}%" if it.gst is not None else "—"
                ])
                text_lines.append(
                    f"{it.origin} -> {it.destination} | {slab_str} | Base Rate: {it.base_rate:.2f} {it.currency}"
                )

            tables.append(tier_rows)

            text_lines.append("")
            text_lines.append("--- Raw JSON Data Preview ---")
            text_lines.append(json.dumps(data, indent=2))

            raw_text = "\n".join(text_lines)

            return {
                "raw_text": raw_text,
                "tables": tables,
                "data": data,
                "extracted_output": extracted,
                "file_name": target_path.name
            }
        finally:
            if temp_file is not None:
                try:
                    os.unlink(temp_file.name)
                except Exception:
                    pass

    @staticmethod
    def extract_rate_card(
        data: Union[str, Dict[str, Any], List[Any]],
        tables: Optional[List[List[List[str]]]] = None,
        confidence_threshold: float = 80.0,
        filename: Optional[str] = None
    ) -> ExtractionOutput:
        """
        Extracts structured carrier metadata, surcharges, and rate tiers
        from arbitrary JSON structures recursively.
        """
        if isinstance(data, str):
            try:
                data = json.loads(data)
            except Exception as e:
                # If raw_text contains the formatted preview, try to locate JSON block
                json_match = re.search(r"(\{.*\}|\[.*\])", data, re.DOTALL)
                if json_match:
                    try:
                        data = json.loads(json_match.group(1))
                    except Exception:
                        raise ValueError(f"Could not parse JSON content: {e}")
                else:
                    raise ValueError(f"Could not parse JSON content: {e}")

        # 1. Extract Header Metadata (search top levels and metadata objects)
        metadata = JSONParser._extract_metadata(data)

        carrier_name = metadata.get("carrier_name")
        service_type = metadata.get("service_type")
        currency = metadata.get("currency") or "USD"
        effective_date = metadata.get("effective_date")
        expiry_date = metadata.get("expiry_date")
        fuel_surcharge = metadata.get("fuel_surcharge")
        gst = metadata.get("gst")
        handling_fee = metadata.get("handling_fee")
        minimum_charge = metadata.get("minimum_charge")
        dimensional_factor = metadata.get("dimensional_factor")
        additional_fees = metadata.get("additional_fees") or {}

        # 2. Recursively Locate Rate Tiers
        initial_context = {
            "carrier": carrier_name,
            "service": service_type,
            "currency": currency,
            "origin": None,
            "destination": None,
            "fuel_surcharge": fuel_surcharge,
            "gst": gst,
            "handling_fee": handling_fee,
            "minimum_charge": minimum_charge,
            "transit_time": None
        }

        raw_items: List[Dict[str, Any]] = []
        JSONParser._locate_rate_items_recursive(data, initial_context, raw_items)

        # 3. Normalize Extracted Items
        extracted_items: List[ExtractedRateItem] = []
        for idx, item_data in enumerate(raw_items):
            item = JSONParser._normalize_rate_item(
                item_data,
                default_currency=currency,
                default_service=service_type,
                default_fsc=fuel_surcharge,
                default_gst=gst,
                default_min_charge=minimum_charge,
                default_handling=handling_fee,
                order_index=idx,
                confidence_threshold=confidence_threshold
            )
            extracted_items.append(item)

        # If header metadata lacked FSC, GST, or Handling, attempt to derive from tiers
        if fuel_surcharge is None and extracted_items:
            fscs = [it.fuel_surcharge for it in extracted_items if it.fuel_surcharge is not None]
            if fscs:
                fuel_surcharge = fscs[0]

        if gst is None and extracted_items:
            gsts = [it.gst for it in extracted_items if it.gst is not None]
            if gsts:
                gst = gsts[0]

        if service_type is None and extracted_items:
            services = [it.service for it in extracted_items if it.service and it.service != "flat"]
            if services:
                service_type = services[0]

        # 4. Confidence Calculations
        field_confidences = {
            "carrier_name": 98.0 if carrier_name else 0.0,
            "service_type": 95.0 if service_type else 60.0,
            "currency": 98.0 if metadata.get("currency") else 70.0,
            "effective_date": 95.0 if effective_date else 0.0,
            "expiry_date": 95.0 if expiry_date else 0.0,
            "fuel_surcharge_percent": 98.0 if fuel_surcharge is not None else 0.0,
            "handling_fee": 95.0 if handling_fee is not None else 0.0,
            "minimum_charge": 95.0 if minimum_charge is not None else 0.0,
            "dimensional_factor": 90.0 if dimensional_factor else 0.0,
            "rate_tiers": 98.0 if len(extracted_items) > 0 else 0.0
        }

        active_confs = [v for k, v in field_confidences.items() if v > 0]
        overall_conf = round(sum(active_confs) / len(active_confs), 1) if active_confs else 0.0

        return ExtractionOutput(
            carrier_name=carrier_name,
            service_type=service_type,
            currency=currency,
            effective_date=effective_date,
            expiry_date=expiry_date,
            fuel_surcharge_percent=fuel_surcharge,
            handling_fee=handling_fee,
            minimum_charge=minimum_charge,
            dimensional_factor=dimensional_factor,
            overall_confidence=overall_conf,
            field_confidences=field_confidences,
            items=extracted_items,
            extractor_used="intelligent_json_parser",
            status="extracted" if len(extracted_items) > 0 else "No Rate Tiers Detected",
            notes=f"Successfully parsed and normalized {len(extracted_items)} rate tiers from JSON structure."
        )

    @staticmethod
    def _extract_metadata(data: Any) -> Dict[str, Any]:
        """
        Extracts carrier, service, currency, dates, FSC, taxes, and fees from JSON.
        Searches root and top-level sub-dictionaries (e.g. metadata, header, contract).
        """
        meta: Dict[str, Any] = {}

        candidate_dicts = []
        if isinstance(data, dict):
            candidate_dicts.append(data)
            for k in ["metadata", "header", "info", "details", "contract", "summary", "general"]:
                val = data.get(k)
                if isinstance(val, dict):
                    candidate_dicts.append(val)

        for d in candidate_dicts:
            # Carrier Name
            if not meta.get("carrier_name"):
                for k in ["carrier", "carrier_name", "carrierName", "provider", "logistics_provider", "company", "vendor"]:
                    val = d.get(k)
                    if isinstance(val, str) and val.strip():
                        meta["carrier_name"] = val.strip()
                        break
                    elif isinstance(val, dict) and val.get("name"):
                        meta["carrier_name"] = str(val["name"]).strip()
                        break

            # Service Type
            if not meta.get("service_type"):
                for k in ["service", "service_type", "serviceType", "service_level", "serviceLevel", "service_name", "mode", "product"]:
                    val = d.get(k)
                    if isinstance(val, str) and val.strip():
                        meta["service_type"] = val.strip()
                        break
                    elif isinstance(val, dict) and val.get("name"):
                        meta["service_type"] = str(val["name"]).strip()
                        break

            # Currency
            if not meta.get("currency"):
                for k in ["currency", "curr", "currency_code", "currencyCode"]:
                    val = d.get(k)
                    if isinstance(val, str) and val.strip():
                        c_upper = val.strip().upper()
                        meta["currency"] = CURRENCY_MAP.get(c_upper, c_upper)
                        break

            # Validity / Dates
            if not meta.get("effective_date") or not meta.get("expiry_date"):
                for k in ["validity", "validity_period", "validityPeriod", "validity_dates", "period"]:
                    val = d.get(k)
                    if isinstance(val, dict):
                        eff = val.get("from") or val.get("start") or val.get("valid_from") or val.get("effective")
                        exp = val.get("to") or val.get("end") or val.get("valid_to") or val.get("expiry") or val.get("expires")
                        if eff and not meta.get("effective_date"):
                            meta["effective_date"] = str(eff).strip()
                        if exp and not meta.get("expiry_date"):
                            meta["expiry_date"] = str(exp).strip()
                    elif isinstance(val, str) and ("-" in val or "to" in val):
                        parts = re.split(r"\s*(?:to|-)\s*", val)
                        if len(parts) >= 2:
                            meta["effective_date"] = parts[0].strip()
                            meta["expiry_date"] = parts[1].strip()

                # Check direct date fields
                if not meta.get("effective_date"):
                    for k in ["effective_date", "effectiveDate", "valid_from", "validFrom", "start_date"]:
                        val = d.get(k)
                        if val:
                            meta["effective_date"] = str(val).strip()
                            break

                if not meta.get("expiry_date"):
                    for k in ["expiry_date", "expiryDate", "valid_to", "validTo", "end_date"]:
                        val = d.get(k)
                        if val:
                            meta["expiry_date"] = str(val).strip()
                            break

            # Fuel Surcharge
            if meta.get("fuel_surcharge") is None:
                for k in ["fuel_surcharge", "fuelSurcharge", "fsc", "fuel", "baf"]:
                    val = d.get(k)
                    num = JSONParser._extract_numeric_value(val)
                    if num is not None:
                        meta["fuel_surcharge"] = num
                        break

            # Taxes / GST
            if meta.get("gst") is None:
                for k in ["taxes", "tax", "gst", "vat"]:
                    val = d.get(k)
                    if isinstance(val, list):
                        for tax_item in val:
                            if isinstance(tax_item, dict):
                                num = JSONParser._extract_numeric_value(tax_item)
                                if num is not None:
                                    meta["gst"] = num
                                    break
                    else:
                        num = JSONParser._extract_numeric_value(val)
                        if num is not None:
                            meta["gst"] = num
                            break

            # Minimum Charge
            if meta.get("minimum_charge") is None:
                for k in ["minimum_charge", "minimumCharge", "min_charge", "min_fee"]:
                    val = d.get(k)
                    num = JSONParser._extract_numeric_value(val)
                    if num is not None:
                        meta["minimum_charge"] = num
                        break

            # Handling Fee
            if meta.get("handling_fee") is None:
                for k in ["handling_fee", "handlingFee", "handling", "terminal_handling", "thc"]:
                    val = d.get(k)
                    num = JSONParser._extract_numeric_value(val)
                    if num is not None:
                        meta["handling_fee"] = num
                        break

            # Dimensional Factor
            if not meta.get("dimensional_factor"):
                for k in ["dimensional_factor", "dimensionalFactor", "dim_factor", "volumetric_factor", "dim_divisor"]:
                    val = d.get(k)
                    if val is not None:
                        meta["dimensional_factor"] = str(val).strip()
                        break

        return meta

    @staticmethod
    def _locate_rate_items_recursive(
        node: Any,
        context: Dict[str, Any],
        collected: List[Dict[str, Any]]
    ):
        """
        Recursively traverses arbitrary nested JSON objects or arrays to locate
        rate tier records while propagating context (origin, dest, service, etc.).
        """
        if isinstance(node, list):
            for element in node:
                JSONParser._locate_rate_items_recursive(element, context, collected)
            return

        if not isinstance(node, dict):
            return

        # 1. Update Context with any lane/service attributes defined at this dictionary level
        current_ctx = dict(context)

        for k in ["origin", "orig", "from", "source", "pickup", "from_location", "origin_city"]:
            val = node.get(k)
            if isinstance(val, str) and val.strip():
                current_ctx["origin"] = val.strip()
                break

        for k in ["destination", "dest", "to", "target", "delivery", "to_location", "dest_city"]:
            val = node.get(k)
            if isinstance(val, str) and val.strip():
                current_ctx["destination"] = val.strip()
                break

        # Check composite lane key e.g. "lane": "Bhubaneswar - Kolkata"
        for k in ["lane", "route", "corridor"]:
            val = node.get(k)
            if isinstance(val, str) and val.strip():
                parts = re.split(r"\s*(?:to|->|-|–|→)\s*", val)
                if len(parts) >= 2:
                    current_ctx["origin"] = parts[0].strip()
                    current_ctx["destination"] = parts[1].strip()

        for k in ["service", "service_type", "serviceType", "mode"]:
            val = node.get(k)
            if isinstance(val, str) and val.strip():
                current_ctx["service"] = val.strip()
                break

        for k in ["currency", "curr"]:
            val = node.get(k)
            if isinstance(val, str) and val.strip():
                c_upper = val.strip().upper()
                current_ctx["currency"] = CURRENCY_MAP.get(c_upper, c_upper)
                break

        for k in ["transit_time", "transitTime", "transit_days", "tat"]:
            val = node.get(k)
            if isinstance(val, (str, int)):
                current_ctx["transit_time"] = str(val).strip()
                break

        fsc_val = JSONParser._extract_numeric_value(node.get("fuel_surcharge") or node.get("fuelSurcharge") or node.get("fsc"))
        if fsc_val is not None:
            current_ctx["fuel_surcharge"] = fsc_val

        gst_val = JSONParser._extract_numeric_value(node.get("gst") or node.get("tax"))
        if gst_val is not None:
            current_ctx["gst"] = gst_val

        # 2. Check if this dictionary itself is a Rate Tier Record
        rate_val = JSONParser._extract_rate_value(node)
        has_lane = bool(current_ctx.get("origin") or current_ctx.get("destination"))
        has_slab = any(k in node for k in ["weight_slab", "weightSlab", "weight_break", "slab", "weight", "weight_min", "weight_max", "min_weight", "max_weight"])

        # If it has a valid numeric rate and either lane info or weight break info:
        is_rate_tier = rate_val is not None and (has_lane or has_slab)

        if is_rate_tier:
            # Combine record fields with inherited context
            item_record = {
                "origin": node.get("origin") or node.get("from") or current_ctx.get("origin") or "",
                "destination": node.get("destination") or node.get("to") or current_ctx.get("destination") or "",
                "service": node.get("service") or node.get("service_type") or current_ctx.get("service"),
                "base_rate": rate_val,
                "weight_slab": node.get("weight_slab") or node.get("weightSlab") or node.get("weight_break") or node.get("slab") or node.get("weight"),
                "weight_min": node.get("weight_min") if "weight_min" in node else node.get("min_weight"),
                "weight_max": node.get("weight_max") if "weight_max" in node else node.get("max_weight"),
                "weight_unit": node.get("weight_unit") or node.get("unit") or current_ctx.get("weight_unit") or "kg",
                "rate_type": node.get("rate_type") or node.get("rateType") or current_ctx.get("rate_type") or "flat",
                "fuel_surcharge": fsc_val if fsc_val is not None else current_ctx.get("fuel_surcharge"),
                "gst": gst_val if gst_val is not None else current_ctx.get("gst"),
                "currency": current_ctx.get("currency"),
                "transit_time": node.get("transit_time") or current_ctx.get("transit_time"),
                "minimum_charge": node.get("minimum_charge") or current_ctx.get("minimum_charge"),
                "handling_fee": node.get("handling_fee") or current_ctx.get("handling_fee"),
                "additional_fees": node.get("additional_fees") or {}
            }
            collected.append(item_record)

        # 3. Check for matrix dictionaries: e.g. "lanes": { "DEL-BOM": { "0-1kg": 150, "1-5kg": 250 } }
        for key, val in node.items():
            if isinstance(val, dict):
                lane_match = re.search(r"([A-Za-z\s]+)\s*(?:to|->|-|–|→)\s*([A-Za-z\s]+)", key)
                if lane_match:
                    sub_ctx = dict(current_ctx)
                    sub_ctx["origin"] = lane_match.group(1).strip()
                    sub_ctx["destination"] = lane_match.group(2).strip()
                    JSONParser._locate_rate_items_recursive(val, sub_ctx, collected)
                    continue

            # Recurse into child structures (lists or dicts)
            if isinstance(val, (list, dict)):
                JSONParser._locate_rate_items_recursive(val, current_ctx, collected)

    @staticmethod
    def _extract_rate_value(d: Dict[str, Any]) -> Optional[float]:
        """Extracts base freight rate number from a candidate dict."""
        rate_keys = ["base_rate", "baseRate", "rate", "price", "cost", "freight_rate", "tariff", "amount", "charge"]
        for k in rate_keys:
            val = d.get(k)
            if val is not None:
                # Exclude rates that are obviously surcharges or tax percentages
                if isinstance(val, dict) and "value" in val:
                    val = val["value"]
                if isinstance(val, (int, float)):
                    f_val = float(val)
                    if f_val > 0:
                        return f_val
                elif isinstance(val, str):
                    # Clean string rate e.g. "$140.00", "140.0"
                    cleaned = re.sub(r"[$€£₹\s,]|USD|INR|EUR|GBP", "", val).strip()
                    try:
                        f_val = float(cleaned)
                        if f_val > 0:
                            return f_val
                    except ValueError:
                        pass
        return None

    @staticmethod
    def _extract_numeric_value(val: Any) -> Optional[float]:
        """Extracts float number from number, string percentage, or nested dict."""
        if val is None:
            return None
        if isinstance(val, (int, float)):
            return float(val)
        if isinstance(val, dict):
            for k in ["value", "rate", "percent", "percentage", "amount"]:
                sub = val.get(k)
                if isinstance(sub, (int, float)):
                    return float(sub)
                elif isinstance(sub, str):
                    clean = re.sub(r"[%$€£₹\s,]", "", sub).strip()
                    try:
                        return float(clean)
                    except ValueError:
                        pass
            return None
        if isinstance(val, str):
            clean = re.sub(r"[%$€£₹\s,]", "", val).strip()
            try:
                return float(clean)
            except ValueError:
                return None
        return None

    @staticmethod
    def _normalize_rate_item(
        raw: Dict[str, Any],
        default_currency: str,
        default_service: Optional[str],
        default_fsc: Optional[float],
        default_gst: Optional[float],
        default_min_charge: Optional[float],
        default_handling: Optional[float],
        order_index: int,
        confidence_threshold: float = 80.0
    ) -> ExtractedRateItem:
        """
        Normalizes a located rate item dictionary into ExtractedRateItem.
        Parses weight breaks, calculates confidence scores, and determines review flag.
        """
        origin = str(raw.get("origin") or "").strip()
        destination = str(raw.get("destination") or "").strip()
        service = str(raw.get("service") or default_service or "Standard").strip()
        base_rate = float(raw.get("base_rate") or 0.0)
        currency = raw.get("currency") or default_currency or "USD"

        # Parse Weight Slab
        slab_raw = raw.get("weight_slab")
        w_min = raw.get("weight_min")
        w_max = raw.get("weight_max")
        w_unit = str(raw.get("weight_unit") or "kg").strip().lower()

        parsed_min = float(w_min) if w_min is not None and str(w_min).strip() != "" else None
        parsed_max = float(w_max) if w_max is not None and str(w_max).strip() != "" else None
        slab_str = None

        if slab_raw and isinstance(slab_raw, str):
            slab_str = slab_raw.strip()
            # Extract numbers and unit from string like "0 - 1 kg", "1-5 kg", "> 100 kg"
            t = slab_str.lower()
            if "lb" in t:
                w_unit = "lbs"
            elif "cbm" in t:
                w_unit = "cbm"
            elif "ton" in t:
                w_unit = "ton"
            else:
                w_unit = "kg"

            range_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:-|to|–|—)\s*(\d+(?:\.\d+)?)", t)
            if range_match:
                try:
                    parsed_min = float(range_match.group(1))
                    parsed_max = float(range_match.group(2))
                except ValueError:
                    pass
            else:
                plus_match = re.search(r"(?:>|\+|over)\s*(\d+(?:\.\d+)?)", t)
                if plus_match:
                    try:
                        parsed_min = float(plus_match.group(1))
                        parsed_max = None
                    except ValueError:
                        pass
                else:
                    max_match = re.search(r"(?:<|under|up to)\s*(\d+(?:\.\d+)?)", t)
                    if max_match:
                        try:
                            parsed_min = 0.0
                            parsed_max = float(max_match.group(1))
                        except ValueError:
                            pass
        elif parsed_min is not None and parsed_max is not None:
            slab_str = f"{parsed_min:g} - {parsed_max:g} {w_unit}"
        elif parsed_min is not None:
            slab_str = f">{parsed_min:g} {w_unit}"
        elif parsed_max is not None:
            slab_str = f"0 - {parsed_max:g} {w_unit}"
        else:
            parsed_min = 0.0
            parsed_max = None
            slab_str = "Standard Weight"

        fuel_surcharge = float(raw["fuel_surcharge"]) if raw.get("fuel_surcharge") is not None else default_fsc
        gst = float(raw["gst"]) if raw.get("gst") is not None else default_gst
        min_charge = float(raw["minimum_charge"]) if raw.get("minimum_charge") is not None else default_min_charge
        handling = float(raw["handling_fee"]) if raw.get("handling_fee") is not None else default_handling

        # Confidence Scoring
        field_conf: Dict[str, float] = {
            "origin": 98.0 if origin else 50.0,
            "destination": 98.0 if destination else 50.0,
            "base_rate": 99.0 if base_rate > 0 else 40.0,
            "service": 95.0 if service else 70.0,
            "weight": 95.0 if slab_str != "Standard Weight" else 80.0,
            "fuel_surcharge": 98.0 if fuel_surcharge is not None else 0.0,
            "gst": 98.0 if gst is not None else 0.0
        }

        active_scores = [v for k, v in field_conf.items() if v > 0]
        avg_conf = round(sum(active_scores) / len(active_scores), 1) if active_scores else 85.0
        needs_review = avg_conf < confidence_threshold or not origin or not destination or base_rate <= 0

        return ExtractedRateItem(
            origin=origin,
            destination=destination,
            service=service,
            weight_slab=slab_str,
            base_rate=base_rate,
            fuel_surcharge=fuel_surcharge,
            gst=gst,
            confidence=avg_conf,
            extraction_status="Needs Review" if needs_review else "Extracted",
            weight_min=parsed_min if parsed_min is not None else 0.0,
            weight_max=parsed_max,
            weight_unit=w_unit,
            rate_type=str(raw.get("rate_type") or service or "flat"),
            currency=currency,
            transit_time=raw.get("transit_time"),
            handling_fee=handling,
            minimum_charge=min_charge,
            additional_fees=raw.get("additional_fees") or {},
            confidence_score=avg_conf,
            field_confidence=field_conf,
            needs_review=needs_review,
            order_index=order_index
        )
