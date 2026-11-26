import re
from typing import Optional, List, Dict, Any, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models import RateCardDocument, RateCardItem, CalculationHistory, generate_calc_id, generate_uuid
from app.schemas import (
    RateCalculationRequest,
    RateCalculationResponse,
    CalculationBreakdown,
    CalculationSourceInfo,
    CalculatorMetaResponse,
    CarrierMeta,
)

CURRENCY_SYMBOLS = {
    "USD": "$",
    "EUR": "€",
    "GBP": "£",
    "INR": "₹",
    "CAD": "C$",
    "AUD": "A$",
    "JPY": "¥",
    "CNY": "¥",
    "SGD": "S$",
    "AED": "AED ",
}

def get_currency_symbol(currency: Optional[str]) -> str:
    if not currency:
        return "$"
    curr_upper = currency.upper().strip()
    return CURRENCY_SYMBOLS.get(curr_upper, f"{curr_upper} ")

def normalize_text(text: Optional[str]) -> str:
    if not text:
        return ""
    # Lowercase, replace non-alphanumeric with spaces, collapse spaces
    cleaned = re.sub(r'[^a-zA-Z0-9\s]', ' ', text.lower())
    return " ".join(cleaned.split())

def location_matches(user_input: str, item_location: str) -> bool:
    """
    Checks if a user input origin/destination matches an item location.
    Supports exact match, containment, airport codes, and token overlap.
    """
    u_norm = normalize_text(user_input)
    it_norm = normalize_text(item_location)

    if not u_norm or not it_norm:
        return False
    if u_norm == it_norm:
        return True
    if u_norm in it_norm or it_norm in u_norm:
        return True

    # Token overlap (e.g. "Chicago" in "ORD Chicago", "FRA" in "FRA Frankfurt")
    u_tokens = set(u_norm.split())
    it_tokens = set(it_norm.split())
    if u_tokens and u_tokens.issubset(it_tokens):
        return True
    if it_tokens and it_tokens.issubset(u_tokens):
        return True

    return False

def parse_dimensional_factor(factor_str: Optional[str]) -> float:
    """Extracts volumetric divisor from string like '5000 cc/kg' or '6000'."""
    if not factor_str:
        return 5000.0
    match = re.search(r'(\d+)', factor_str)
    if match:
        try:
            val = float(match.group(1))
            if val > 0:
                return val
        except ValueError:
            pass
    return 5000.0


class FreightCalculatorService:
    @staticmethod
    def get_calculator_metadata(db: Session) -> CalculatorMetaResponse:
        """
        Retrieves real available carriers, distinct services, routes, and currencies
        directly from stored rate cards.
        """
        docs = (
            db.query(RateCardDocument)
            .filter(
                RateCardDocument.carrier_name.isnot(None),
                RateCardDocument.carrier_name != "",
                RateCardDocument.status != "failed"
            )
            .all()
        )

        carrier_map: Dict[str, Dict[str, Any]] = {}

        for doc in docs:
            c_name = doc.carrier_name.strip()
            if c_name not in carrier_map:
                carrier_map[c_name] = {
                    "carrier_name": c_name,
                    "services": set(),
                    "origins": set(),
                    "destinations": set(),
                    "currencies": set(),
                    "document_count": 0,
                }
            carrier_map[c_name]["document_count"] += 1
            if doc.currency:
                carrier_map[c_name]["currencies"].add(doc.currency)
            if doc.service_type:
                carrier_map[c_name]["services"].add(doc.service_type)

            for item in doc.items:
                if item.origin:
                    carrier_map[c_name]["origins"].add(item.origin.strip())
                if item.destination:
                    carrier_map[c_name]["destinations"].add(item.destination.strip())
                if item.rate_type and item.rate_type not in ["flat", "per_kg", "per_lb"]:
                    carrier_map[c_name]["services"].add(item.rate_type.strip())
                if item.currency:
                    carrier_map[c_name]["currencies"].add(item.currency.strip())

        carrier_list: List[CarrierMeta] = []
        for c_name in sorted(carrier_map.keys()):
            info = carrier_map[c_name]
            carrier_list.append(
                CarrierMeta(
                    carrier_name=info["carrier_name"],
                    services=sorted(list(info["services"])),
                    origins=sorted(list(info["origins"])),
                    destinations=sorted(list(info["destinations"])),
                    currencies=sorted(list(info["currencies"])),
                    document_count=info["document_count"],
                )
            )

        return CalculatorMetaResponse(carriers=carrier_list)

    @staticmethod
    def calculate_rate(request: RateCalculationRequest, db: Session) -> RateCalculationResponse:
        """
        Executes end-to-end freight calculation against actual stored rate cards.
        """
        # 1. Validate inputs
        if request.weight <= 0:
            return RateCalculationResponse(
                success=False,
                error_type="INVALID_INPUT",
                message="Weight must be a positive number greater than 0."
            )

        quantity = request.quantity if (request.quantity and request.quantity >= 1) else 1

        # 2. Find carrier documents
        carrier_query = request.carrier.strip().lower()
        docs = (
            db.query(RateCardDocument)
            .filter(
                func.lower(RateCardDocument.carrier_name) == carrier_query,
                RateCardDocument.status != "failed"
            )
            .all()
        )

        if not docs:
            # Check for partial carrier name match
            all_docs = db.query(RateCardDocument).filter(RateCardDocument.status != "failed").all()
            docs = [d for d in all_docs if d.carrier_name and carrier_query in d.carrier_name.lower()]

        if not docs:
            return RateCalculationResponse(
                success=False,
                error_type="NO_RATE_CARD",
                message=f"No rate card available for selected carrier '{request.carrier}'."
            )

        # 3. Calculate Chargeable Weight (including dimensional factor if provided)
        input_unit = (request.weight_unit or "kg").lower().strip()
        actual_weight_kg = request.weight
        if input_unit in ["g", "grams"]:
            actual_weight_kg = request.weight / 1000.0
        elif input_unit in ["lbs", "lb", "pound", "pounds"]:
            actual_weight_kg = request.weight * 0.45359237

        # Check volumetric dimensions
        is_volumetric = False
        volumetric_weight_kg = None
        has_dims = (
            request.length is not None and request.length > 0 and
            request.width is not None and request.width > 0 and
            request.height is not None and request.height > 0
        )

        dim_factor = 5000.0
        for d in docs:
            if d.dimensional_factor:
                dim_factor = parse_dimensional_factor(d.dimensional_factor)
                break

        if has_dims:
            volume_cc = request.length * request.width * request.height
            volumetric_weight_kg = round(volume_cc / dim_factor, 3)
            if volumetric_weight_kg > actual_weight_kg:
                chargeable_weight_kg = volumetric_weight_kg
                is_volumetric = True
            else:
                chargeable_weight_kg = actual_weight_kg
        else:
            chargeable_weight_kg = actual_weight_kg

        # 4. Route Matching across carrier's documents
        candidate_items: List[Tuple[RateCardDocument, RateCardItem]] = []
        for doc in docs:
            for it in doc.items:
                if location_matches(request.origin, it.origin) and location_matches(request.destination, it.destination):
                    candidate_items.append((doc, it))

        if not candidate_items:
            return RateCalculationResponse(
                success=False,
                error_type="NO_MATCHING_ROUTE",
                message=f"No matching origin/destination rule found for '{request.origin}' to '{request.destination}' under carrier '{request.carrier}'."
            )

        # 5. Service Level Filtering (if requested)
        if request.service and request.service.strip():
            target_service = request.service.strip().lower()
            service_matched_items = []
            for doc, it in candidate_items:
                it_srv = (it.rate_type or "").lower()
                doc_srv = (doc.service_type or "").lower()
                if (
                    target_service == it_srv or
                    target_service in it_srv or
                    it_srv in target_service or
                    target_service in doc_srv or
                    doc_srv in target_service
                ):
                    service_matched_items.append((doc, it))

            if not service_matched_items:
                avail_services = sorted(list(set(
                    (it.rate_type or doc.service_type)
                    for doc, it in candidate_items
                    if (it.rate_type or doc.service_type)
                )))
                avail_str = f" Available service(s) for this route: {', '.join(avail_services)}" if avail_services else ""
                return RateCalculationResponse(
                    success=False,
                    error_type="NO_MATCHING_SERVICE",
                    message=f"No matching service '{request.service}' for carrier '{request.carrier}' on route '{request.origin}' to '{request.destination}'.{avail_str}"
                )
            candidate_items = service_matched_items

        # 6. Weight Slab / Tier Selection
        # Convert chargeable weight to item's weight unit if needed
        # Items are usually kg or lbs
        matched_item: Optional[RateCardItem] = None
        matched_doc: Optional[RateCardDocument] = None

        # Sort candidate items by weight_min ascending
        candidate_items.sort(key=lambda pair: (pair[1].weight_min if pair[1].weight_min is not None else 0.0))

        # Check weights in each candidate item's unit
        for doc, it in candidate_items:
            it_unit = (it.weight_unit or "kg").lower().strip()
            if it_unit in ["lbs", "lb"]:
                w_to_check = chargeable_weight_kg * 2.20462262
            elif it_unit in ["g", "grams"]:
                w_to_check = chargeable_weight_kg * 1000.0
            else:
                w_to_check = chargeable_weight_kg

            w_min = it.weight_min if it.weight_min is not None else 0.0
            w_max = it.weight_max

            # Tier boundary check:
            # - If unbounded upper tier: w_max is None or w_max == 0
            # - If first tier with w_min == 0: 0 <= w <= w_max
            # - Subsequent tiers: w_min < w <= w_max (with small tolerance for edge cases)
            if w_max is None:
                if w_to_check >= w_min:
                    matched_item = it
                    matched_doc = doc
                    break
            else:
                if w_min <= w_to_check <= w_max:
                    matched_item = it
                    matched_doc = doc
                    break

        if not matched_item:
            # Analyze why weight didn't match any tier
            first_it = candidate_items[0][1]
            it_unit = first_it.weight_unit or "kg"
            min_avail = min(
                (it.weight_min if it.weight_min is not None else 0.0)
                for _, it in candidate_items
            )
            finite_maxes = [it.weight_max for _, it in candidate_items if it.weight_max is not None]
            has_unbounded = any(it.weight_max is None for _, it in candidate_items)

            # Compare in item unit
            if it_unit in ["lbs", "lb"]:
                w_check = chargeable_weight_kg * 2.20462262
            else:
                w_check = chargeable_weight_kg

            if w_check < min_avail:
                return RateCalculationResponse(
                    success=False,
                    error_type="WEIGHT_OUTSIDE_TIERS",
                    message=f"Chargeable weight ({w_check:.2f} {it_unit}) is below the available tiers (minimum {min_avail:g} {it_unit})."
                )
            if not has_unbounded and finite_maxes and w_check > max(finite_maxes):
                max_avail = max(finite_maxes)
                return RateCalculationResponse(
                    success=False,
                    error_type="WEIGHT_OUTSIDE_TIERS",
                    message=f"Chargeable weight ({w_check:.2f} {it_unit}) exceeds the available tiers (maximum {max_avail:g} {it_unit})."
                )

            return RateCalculationResponse(
                success=False,
                error_type="WEIGHT_OUTSIDE_TIERS",
                message=f"Weight ({request.weight} {request.weight_unit}) does not fall into any available rate tier."
            )

        # 7. Check Missing Rate Data
        if matched_item.base_rate is None or matched_item.base_rate < 0:
            return RateCalculationResponse(
                success=False,
                error_type="MISSING_RATE_DATA",
                message="Matching rate tier was found, but the base rate is missing or invalid in the rate card."
            )

        # 8. Compute Freight & Surcharges using actual stored values
        currency = matched_item.currency or matched_doc.currency or "USD"
        curr_sym = get_currency_symbol(currency)

        # Base Freight calculation
        is_per_weight = (matched_item.rate_type or "").lower() in ["per_kg", "per_lb", "per_100lb", "per_cbm"]
        if is_per_weight:
            base_freight = round(matched_item.base_rate * chargeable_weight_kg * quantity, 2)
        else:
            base_freight = round(matched_item.base_rate * quantity, 2)

        # Minimum Charge enforcement (if present in rate card)
        min_charge = matched_item.minimum_charge
        if min_charge is None:
            min_charge = matched_doc.minimum_charge

        min_charge_applied = False
        if min_charge is not None and min_charge > 0:
            if base_freight < min_charge:
                base_freight = round(float(min_charge), 2)
                min_charge_applied = True

        base_freight_display = f"{curr_sym}{base_freight:.2f}"

        # Fuel Surcharge (only if present in rate card)
        fsc_percent: Optional[float] = None
        fuel_surcharge_amount: Optional[float] = None
        fuel_surcharge_display = "Not specified"

        # Check item fuel_surcharge or doc fuel_surcharge_percent or field_confidences surcharges
        if matched_item.fuel_surcharge is not None and matched_item.fuel_surcharge > 0:
            fsc_percent = float(matched_item.fuel_surcharge)
        elif matched_doc.fuel_surcharge_percent is not None and matched_doc.fuel_surcharge_percent > 0:
            fsc_percent = float(matched_doc.fuel_surcharge_percent)
        elif matched_doc.field_confidences and isinstance(matched_doc.field_confidences, dict):
            surcharges = matched_doc.field_confidences.get("surcharges", {})
            fsc_node = surcharges.get("fuel_surcharge")
            if isinstance(fsc_node, dict) and fsc_node.get("value") is not None:
                try:
                    fsc_percent = float(fsc_node["value"])
                except (ValueError, TypeError):
                    pass

        if fsc_percent is not None and fsc_percent > 0:
            fuel_surcharge_amount = round(base_freight * (fsc_percent / 100.0), 2)
            fuel_surcharge_display = f"{curr_sym}{fuel_surcharge_amount:.2f} ({fsc_percent:g}%)"

        # Additional Charges (handling fee, accessorials if in rate card)
        additional_charges_amount: Optional[float] = None
        additional_charges_display = "Not specified"
        add_total = 0.0
        has_add_charges = False

        handling = matched_item.handling_fee if matched_item.handling_fee is not None else matched_doc.handling_fee
        if handling is not None and handling > 0:
            add_total += float(handling)
            has_add_charges = True

        # Check item additional_fees
        if matched_item.additional_fees and isinstance(matched_item.additional_fees, dict):
            for k, v in matched_item.additional_fees.items():
                if k in ["gst", "gst_percent", "fuel_surcharge"]:
                    continue  # handled separately
                if isinstance(v, (int, float)) and v > 0:
                    add_total += float(v)
                    has_add_charges = True
                elif isinstance(v, dict) and "value" in v and isinstance(v["value"], (int, float)) and v["value"] > 0:
                    if v.get("unit") in ["INR", "USD", "EUR", "flat", "$"]:
                        add_total += float(v["value"])
                        has_add_charges = True

        if has_add_charges:
            additional_charges_amount = round(add_total, 2)
            additional_charges_display = f"{curr_sym}{additional_charges_amount:.2f}"

        # Taxable Amount
        taxable_amount = base_freight + (fuel_surcharge_amount or 0.0) + (additional_charges_amount or 0.0)
        taxable_amount = round(taxable_amount, 2)
        taxable_amount_display = f"{curr_sym}{taxable_amount:.2f}"

        # GST / Tax (only if present in rate card)
        gst_percent: Optional[float] = None
        gst_amount: Optional[float] = None
        gst_display = "Not specified"

        if matched_item.gst is not None and matched_item.gst > 0:
            gst_percent = float(matched_item.gst)
        elif matched_item.additional_fees and isinstance(matched_item.additional_fees, dict):
            gst_val = matched_item.additional_fees.get("gst_percent")
            if gst_val is None and isinstance(matched_item.additional_fees.get("gst"), dict):
                gst_val = matched_item.additional_fees["gst"].get("value")
            if gst_val is not None:
                try:
                    gst_percent = float(gst_val)
                except (ValueError, TypeError):
                    pass

        if gst_percent is None and matched_doc.field_confidences and isinstance(matched_doc.field_confidences, dict):
            surcharges = matched_doc.field_confidences.get("surcharges", {})
            gst_node = surcharges.get("gst")
            if isinstance(gst_node, dict) and gst_node.get("value") is not None:
                try:
                    gst_percent = float(gst_node["value"])
                except (ValueError, TypeError):
                    pass

        if gst_percent is not None and gst_percent > 0:
            gst_amount = round(taxable_amount * (gst_percent / 100.0), 2)
            gst_display = f"{curr_sym}{gst_amount:.2f} ({gst_percent:g}%)"

        # Final Freight
        final_freight = taxable_amount + (gst_amount or 0.0)
        final_freight = round(final_freight, 2)
        final_freight_display = f"{curr_sym}{final_freight:.2f}"

        # 9. Build Source & Breakdown
        weight_slab_display = matched_item.weight_slab
        if not weight_slab_display:
            w_u = matched_item.weight_unit or "kg"
            if matched_item.weight_max is not None:
                weight_slab_display = f"{matched_item.weight_min:g} - {matched_item.weight_max:g} {w_u}"
            else:
                weight_slab_display = f"> {matched_item.weight_min:g} {w_u}"

        service_display = matched_item.rate_type or matched_doc.service_type

        source_info = CalculationSourceInfo(
            carrier_name=matched_doc.carrier_name,
            document_id=matched_doc.id,
            document_name=matched_doc.original_filename or matched_doc.filename,
            service=service_display,
            weight_slab=weight_slab_display,
            matched_tier_id=matched_item.id,
            currency=currency,
            effective_date=matched_doc.effective_date,
            expiry_date=matched_doc.expiry_date,
            transit_time=matched_item.transit_time,
            chargeable_weight=round(chargeable_weight_kg, 3),
            chargeable_weight_unit="kg",
            actual_weight=round(actual_weight_kg, 3),
            is_volumetric=is_volumetric,
            volumetric_weight=round(volumetric_weight_kg, 3) if volumetric_weight_kg else None,
            minimum_charge_applied=min_charge_applied,
            minimum_charge=float(min_charge) if min_charge else None,
            confidence_score=matched_item.confidence_score
        )

        breakdown = CalculationBreakdown(
            base_freight=base_freight,
            base_freight_display=base_freight_display,
            fuel_surcharge=fuel_surcharge_amount,
            fuel_surcharge_display=fuel_surcharge_display,
            fuel_surcharge_percent=fsc_percent,
            additional_charges=additional_charges_amount,
            additional_charges_display=additional_charges_display,
            taxable_amount=taxable_amount,
            taxable_amount_display=taxable_amount_display,
            gst=gst_amount,
            gst_display=gst_display,
            gst_percent=gst_percent,
            final_freight=final_freight,
            final_freight_display=final_freight_display,
            currency=currency
        )

        # 10. Persist successful calculation to CalculationHistory
        calc_id = generate_calc_id()
        saved_calc_id = None
        history_saved = False
        history_warning = None

        try:
            history_record = CalculationHistory(
                id=generate_uuid(),
                calculation_id=calc_id,
                carrier=matched_doc.carrier_name or request.carrier,
                origin=request.origin,
                destination=request.destination,
                service_level=service_display or request.service,
                quantity=quantity,
                entered_weight=request.weight,
                weight_unit=request.weight_unit or "kg",
                length=request.length,
                width=request.width,
                height=request.height,
                dimension_unit=request.dimension_unit or "cm",
                chargeable_weight=source_info.chargeable_weight,
                chargeable_weight_unit=source_info.chargeable_weight_unit,
                is_volumetric=source_info.is_volumetric,
                volumetric_weight=source_info.volumetric_weight,
                base_freight=breakdown.base_freight,
                fuel_surcharge=breakdown.fuel_surcharge,
                fuel_surcharge_percent=breakdown.fuel_surcharge_percent,
                additional_charges=breakdown.additional_charges,
                taxable_amount=breakdown.taxable_amount,
                gst=breakdown.gst,
                gst_percent=breakdown.gst_percent,
                final_freight=breakdown.final_freight,
                currency=currency,
                document_id=matched_doc.id,
                document_name=matched_doc.original_filename or matched_doc.filename,
                weight_slab=weight_slab_display,
                matched_tier_id=matched_item.id,
                transit_time=matched_item.transit_time,
                minimum_charge_applied=min_charge_applied,
                minimum_charge=float(min_charge) if min_charge else None,
            )
            db.add(history_record)
            db.commit()
            db.refresh(history_record)
            saved_calc_id = history_record.calculation_id
            history_saved = True
        except Exception as e:
            try:
                db.rollback()
            except Exception:
                pass
            history_saved = False
            saved_calc_id = None
            history_warning = f"Calculation succeeded, but could not be saved to history: {str(e)}"

        return RateCalculationResponse(
            success=True,
            calculation_id=saved_calc_id,
            history_saved=history_saved,
            history_warning=history_warning,
            breakdown=breakdown,
            source=source_info,
            message="Freight calculated successfully from stored rate card."
        )

    @staticmethod
    def get_calculation_history(db: Session, limit: int = 50, offset: int = 0) -> List[CalculationHistory]:
        """
        Retrieves recent successful calculations in descending order of creation.
        """
        return (
            db.query(CalculationHistory)
            .order_by(CalculationHistory.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_calculation_by_id(db: Session, calculation_id: str) -> Optional[CalculationHistory]:
        """
        Retrieves a calculation record by either its calculation_id (e.g. CALC-XXXX)
        or internal primary key UUID.
        """
        return (
            db.query(CalculationHistory)
            .filter(
                (CalculationHistory.calculation_id == calculation_id) |
                (CalculationHistory.id == calculation_id)
            )
            .first()
        )

    @staticmethod
    def clear_calculation_history(db: Session) -> int:
        """
        Deletes all rows from calculation_history table while preserving all
        rate cards, documents, uploaded files, and application settings.
        Returns the number of deleted records.
        """
        try:
            deleted_count = db.query(CalculationHistory).delete(synchronize_session=False)
            db.commit()
            return deleted_count
        except Exception:
            db.rollback()
            raise


