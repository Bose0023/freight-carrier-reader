import io
import csv
import json
from typing import List, Dict, Any
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from app.models import RateCardDocument, RateCardItem

CURRENCY_SYMBOLS = {
    "INR": "₹",
    "USD": "$",
    "EUR": "€",
    "GBP": "£",
    "CAD": "C$",
    "AUD": "A$",
    "JPY": "¥",
    "CNY": "¥"
}

def get_symbol(currency_code: str) -> str:
    if not currency_code:
        return "$"
    return CURRENCY_SYMBOLS.get(currency_code.upper().strip(), currency_code)

class ExportService:
    @staticmethod
    def to_csv(document: RateCardDocument, items: List[RateCardItem]) -> str:
        """Generates a clean CSV string of the rate card."""
        output = io.StringIO()
        writer = csv.writer(output)

        curr_sym = get_symbol(document.currency)

        # Header metadata block
        writer.writerow(["# CARRIER RATE CARD EXPORT"])
        writer.writerow(["Carrier", document.carrier_name or "N/A"])
        writer.writerow(["Service", document.service_type or "N/A"])
        writer.writerow(["Currency", f"{document.currency} ({curr_sym})"])
        writer.writerow(["Effective Date", document.effective_date or "N/A"])
        if document.fuel_surcharge_percent is not None:
            writer.writerow(["Fuel Surcharge (%)", f"{document.fuel_surcharge_percent}%"])
        if document.handling_fee is not None:
            writer.writerow(["Handling Fee", f"{curr_sym} {document.handling_fee:.2f}"])
        if document.minimum_charge is not None:
            writer.writerow(["Minimum Charge", f"{curr_sym} {document.minimum_charge:.2f}"])
        if document.dimensional_factor:
            writer.writerow(["Dimensional Factor", document.dimensional_factor])
        writer.writerow([])  # Blank row

        # Table headers
        headers = [
            "Origin",
            "Destination",
            "Service Mode",
            "Weight Min",
            "Weight Max",
            "Weight Unit",
            f"Base Rate ({document.currency})",
            "Fuel Surcharge (%)",
            "GST (%)",
            "Transit Time",
            "Confidence (%)",
            "Status"
        ]
        writer.writerow(headers)

        for item in items:
            add_fees = item.additional_fees if isinstance(item.additional_fees, dict) else {}
            gst_val = getattr(item, "gst", None) or (add_fees.get("gst", {}).get("value") if isinstance(add_fees.get("gst"), dict) else add_fees.get("gst_percent"))

            writer.writerow([
                item.origin,
                item.destination,
                item.rate_type or "Standard",
                item.weight_min if item.weight_min is not None else 0,
                item.weight_max if item.weight_max is not None else "Above",
                item.weight_unit,
                f"{item.base_rate:.2f}",
                f"{item.fuel_surcharge}%" if item.fuel_surcharge is not None else "Missing",
                f"{gst_val}%" if gst_val is not None else "Missing",
                item.transit_time or "",
                f"{item.confidence_score:.1f}",
                "Edited" if item.is_manually_edited else ("Needs Review" if item.needs_review else "Extracted")
            ])

        # Separate Additional Charges Section in CSV
        surcharges = document.field_confidences.get("surcharges", {}) if isinstance(document.field_confidences, dict) else {}
        if surcharges:
            writer.writerow([])
            writer.writerow(["=== ADDITIONAL CHARGES & ACCESSORIALS ==="])
            writer.writerow(["Charge", "Rate / Amount", "Basis", "Remarks"])
            for s_key, s_data in surcharges.items():
                r_str = s_data.get("raw_rate") or (f"{s_data.get('value')}%" if s_data.get("unit") == "%" else f"{curr_sym}{s_data.get('value')}")
                writer.writerow([
                    s_data.get("charge_name", s_key),
                    r_str,
                    s_data.get("basis", "Per shipment"),
                    s_data.get("remarks", "")
                ])

        return output.getvalue()

    @staticmethod
    def to_excel(document: RateCardDocument, items: List[RateCardItem]) -> bytes:
        """Generates a professionally styled Excel workbook."""
        wb = Workbook()
        ws = wb.active
        ws.title = "Carrier Rate Card"

        curr_sym = get_symbol(document.currency)

        # Theme styles
        navy_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
        light_gray_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
        warning_fill = PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid")
        
        white_bold_font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
        title_font = Font(name="Segoe UI", size=14, bold=True, color="0F172A")
        sub_font = Font(name="Segoe UI", size=10, color="475569")
        bold_font = Font(name="Segoe UI", size=10, bold=True, color="1E293B")
        regular_font = Font(name="Segoe UI", size=10, color="1E293B")
        
        thin_border = Border(
            left=Side(style="thin", color="E2E8F0"),
            right=Side(style="thin", color="E2E8F0"),
            top=Side(style="thin", color="E2E8F0"),
            bottom=Side(style="thin", color="E2E8F0")
        )

        # Title
        ws.merge_cells("A1:G1")
        ws["A1"] = f"{document.carrier_name or 'Carrier'} Rate Card — {document.service_type or 'General Rates'}"
        ws["A1"].font = title_font
        ws["A1"].alignment = Alignment(vertical="center")

        ws["A2"] = f"Exported from RatePilot AI SaaS | Currency: {document.currency} ({curr_sym})"
        ws["A2"].font = sub_font

        # Metadata Card Grid (Rows 4-6)
        meta_items = [
            ("Carrier Name", document.carrier_name or "N/A"),
            ("Service Level", document.service_type or "N/A"),
            ("Effective Date", document.effective_date or "N/A"),
            ("Expiry Date", document.expiry_date or "N/A"),
            ("Fuel Surcharge", f"{document.fuel_surcharge_percent}%" if document.fuel_surcharge_percent is not None else "N/A"),
            ("Min Charge", f"{curr_sym} {document.minimum_charge:.2f}" if document.minimum_charge is not None else "N/A"),
            ("Handling Fee", f"{curr_sym} {document.handling_fee:.2f}" if document.handling_fee is not None else "N/A"),
            ("Dim Factor", document.dimensional_factor or "N/A")
        ]

        row_curr = 4
        for idx, (label, val) in enumerate(meta_items):
            col_lbl = (idx % 4) * 2 + 1
            col_val = col_lbl + 1
            r = row_curr + (idx // 4)
            
            c1 = ws.cell(row=r, column=col_lbl, value=label)
            c1.font = bold_font
            c1.fill = light_gray_fill
            c1.border = thin_border
            
            c2 = ws.cell(row=r, column=col_val, value=val)
            c2.font = regular_font
            c2.border = thin_border

        # Data Table Header (Row 8)
        table_start_row = 8
        headers = [
            "Origin", "Destination", "Service Mode", "Weight Min", "Weight Max", "Unit",
            f"Base Rate ({curr_sym})", "Fuel Surcharge (%)", "GST (%)", "Transit Time", "Confidence", "Status"
        ]

        for col_idx, h_text in enumerate(headers, 1):
            c = ws.cell(row=table_start_row, column=col_idx, value=h_text)
            c.font = white_bold_font
            c.fill = navy_fill
            c.alignment = Alignment(horizontal="center" if col_idx > 2 else "left", vertical="center")
            c.border = thin_border

        ws.row_dimensions[table_start_row].height = 24

        # Table Rows
        for r_idx, item in enumerate(items, table_start_row + 1):
            status_text = "Edited" if item.is_manually_edited else ("Needs Review" if item.needs_review else "Extracted")
            add_fees = item.additional_fees if isinstance(item.additional_fees, dict) else {}
            gst_val = getattr(item, "gst", None) or (add_fees.get("gst", {}).get("value") if isinstance(add_fees.get("gst"), dict) else add_fees.get("gst_percent"))

            row_data = [
                item.origin,
                item.destination,
                item.rate_type or "Standard",
                item.weight_min if item.weight_min is not None else 0.0,
                item.weight_max if item.weight_max is not None else "Above",
                item.weight_unit,
                item.base_rate,
                f"{item.fuel_surcharge}%" if item.fuel_surcharge is not None else "-",
                f"{gst_val}%" if gst_val is not None else "-",
                item.transit_time or "-",
                f"{item.confidence_score:.1f}%",
                status_text
            ]

            for c_idx, val in enumerate(row_data, 1):
                cell = ws.cell(row=r_idx, column=c_idx, value=val)
                cell.font = regular_font
                cell.border = thin_border
                
                # Format numbers
                if c_idx == 7 and isinstance(val, (int, float)):
                    cell.number_format = "#,##0.00"
                    cell.alignment = Alignment(horizontal="right")
                elif c_idx in [4, 5] and isinstance(val, (int, float)):
                    cell.number_format = "#,##0.0"
                    cell.alignment = Alignment(horizontal="right")
                elif c_idx in [8, 9, 11, 12]:
                    cell.alignment = Alignment(horizontal="center")

                # Highlight low confidence row
                if item.needs_review:
                    cell.fill = warning_fill

        # Auto-adjust column widths
        for col in ws.columns:
            max_len = 0
            col_letter = get_column_letter(col[0].column)
            for cell in col:
                if cell.row > 2 and cell.value:
                    max_len = max(max_len, len(str(cell.value)))
            ws.column_dimensions[col_letter].width = max(max_len + 3, 12)

        # Create Separate Sheet for Additional Charges
        surcharges = document.field_confidences.get("surcharges", {}) if isinstance(document.field_confidences, dict) else {}
        if surcharges:
            ws_ac = wb.create_sheet(title="Additional Charges")
            ac_headers = ["Charge", "Rate / Amount", "Basis", "Remarks"]
            for col_idx, h_text in enumerate(ac_headers, 1):
                c = ws_ac.cell(row=1, column=col_idx, value=h_text)
                c.font = white_bold_font
                c.fill = navy_fill
                c.border = thin_border
                c.alignment = Alignment(horizontal="center" if col_idx == 2 else "left")

            ws_ac.row_dimensions[1].height = 24

            for row_idx, (s_key, s_data) in enumerate(surcharges.items(), 2):
                r_str = s_data.get("raw_rate") or (f"{s_data.get('value')}%" if s_data.get("unit") == "%" else f"{curr_sym} {s_data.get('value')}")
                r_data = [
                    s_data.get("charge_name", s_key),
                    r_str,
                    s_data.get("basis", "Per shipment"),
                    s_data.get("remarks", "")
                ]
                for c_idx, val in enumerate(r_data, 1):
                    c = ws_ac.cell(row=row_idx, column=c_idx, value=val)
                    c.font = regular_font
                    c.border = thin_border
                    if c_idx == 2:
                        c.alignment = Alignment(horizontal="center")

            for col in ws_ac.columns:
                max_len = 0
                col_letter = get_column_letter(col[0].column)
                for cell in col:
                    if cell.value:
                        max_len = max(max_len, len(str(cell.value)))
                ws_ac.column_dimensions[col_letter].width = max(max_len + 4, 15)

        output = io.BytesIO()
        wb.save(output)
        return output.getvalue()

    @staticmethod
    def to_json(document: RateCardDocument, items: List[RateCardItem]) -> Dict[str, Any]:
        """Generates standard JSON export structure."""
        return {
            "document_id": document.id,
            "filename": document.original_filename,
            "carrier_name": document.carrier_name,
            "service_type": document.service_type,
            "currency": document.currency,
            "currency_symbol": get_symbol(document.currency),
            "effective_date": document.effective_date,
            "expiry_date": document.expiry_date,
            "fuel_surcharge_percent": document.fuel_surcharge_percent,
            "handling_fee": document.handling_fee,
            "minimum_charge": document.minimum_charge,
            "dimensional_factor": document.dimensional_factor,
            "overall_confidence": document.overall_confidence,
            "field_confidences": document.field_confidences or {},
            "total_items": len(items),
            "items": [
                {
                    "id": item.id,
                    "origin": item.origin,
                    "destination": item.destination,
                    "service": item.service or item.rate_type,
                    "service_mode": item.rate_type,
                    "weight_slab": item.weight_slab,
                    "weight_min": item.weight_min,
                    "weight_max": item.weight_max,
                    "weight_unit": item.weight_unit,
                    "base_rate": item.base_rate,
                    "currency": item.currency,
                    "fuel_surcharge": item.fuel_surcharge,
                    "gst": getattr(item, "gst", None),
                    "handling_fee": item.handling_fee,
                    "minimum_charge": item.minimum_charge,
                    "transit_time": item.transit_time,
                    "confidence": item.confidence if hasattr(item, "confidence") else item.confidence_score,
                    "confidence_score": item.confidence_score,
                    "field_confidence": item.field_confidence or {},
                    "is_manually_edited": item.is_manually_edited,
                    "needs_review": item.needs_review,
                    "extraction_status": item.extraction_status if hasattr(item, "extraction_status") else ("Needs Review" if item.needs_review else "Extracted")
                }
                for item in items
            ]
        }
