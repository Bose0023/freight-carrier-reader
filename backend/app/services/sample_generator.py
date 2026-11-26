import os
from pathlib import Path
import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from PIL import Image, ImageDraw, ImageFont

def generate_all_samples(samples_dir: Path):
    samples_dir.mkdir(parents=True, exist_ok=True)
    
    gen_fedex_excel(samples_dir / "sample_fedex_express.xlsx")
    gen_dhl_csv(samples_dir / "sample_dhl_freight.csv")
    gen_maersk_pdf(samples_dir / "sample_maersk_ocean.pdf")
    gen_ups_image(samples_dir / "sample_ups_ground.png")
    print("All sample rate cards generated successfully!")

def gen_fedex_excel(file_path: Path):
    wb = Workbook()
    ws = wb.active
    ws.title = "FedEx Rate Card"

    # Header styling
    header_fill = PatternFill(start_color="4D148C", end_color="4D148C", fill_type="solid")  # FedEx purple
    accent_fill = PatternFill(start_color="FF6600", end_color="FF6600", fill_type="solid")  # FedEx orange
    light_fill = PatternFill(start_color="F3F4F6", end_color="F3F4F6", fill_type="solid")
    white_font = Font(name="Arial", size=11, bold=True, color="FFFFFF")
    title_font = Font(name="Arial", size=14, bold=True, color="4D148C")
    bold_font = Font(name="Arial", size=10, bold=True)

    # Title & Metadata
    ws["A1"] = "FedEx Express - 2024 Standard Commercial Rate Card"
    ws["A1"].font = title_font
    
    ws["A3"] = "Carrier:"
    ws["B3"] = "FedEx Express"
    ws["A4"] = "Service Level:"
    ws["B4"] = "Priority Overnight"
    ws["A5"] = "Currency:"
    ws["B5"] = "USD"
    ws["A6"] = "Effective Date:"
    ws["B6"] = "2024-01-01"
    ws["A7"] = "Expiry Date:"
    ws["B7"] = "2024-12-31"

    ws["D3"] = "Fuel Surcharge:"
    ws["E3"] = "14.5%"
    ws["D4"] = "Minimum Charge:"
    ws["E4"] = "$35.00"
    ws["D5"] = "Handling Fee:"
    ws["E5"] = "$12.50"
    ws["D6"] = "Dimensional Factor:"
    ws["E6"] = "5000 cc/kg"

    for r in range(3, 8):
        ws[f"A{r}"].font = bold_font
        ws[f"D{r}"].font = bold_font

    # Rates Table Header
    headers = [
        "Origin Zone", "Destination Zone", "Weight 0-5 kg", "Weight 5-10 kg",
        "Weight 10-25 kg", "Weight 25-50 kg", "Weight +50 kg", "Transit Time"
    ]
    for col_idx, text in enumerate(headers, 1):
        cell = ws.cell(row=9, column=col_idx, value=text)
        cell.font = white_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")

    # Data Rows
    data = [
        ["Zone 1 (Northeast)", "Zone 2 (Mid-Atlantic)", 24.50, 38.00, 72.50, 125.00, 210.00, "1-2 Days"],
        ["Zone 1 (Northeast)", "Zone 3 (Southeast)", 29.00, 44.50, 84.00, 148.00, 245.00, "2 Days"],
        ["Zone 1 (Northeast)", "Zone 4 (Midwest)", 32.50, 49.00, 92.50, 162.00, 268.00, "2 Days"],
        ["Zone 1 (Northeast)", "Zone 5 (Mountain)", 38.00, 56.50, 108.00, 188.00, 310.00, "2-3 Days"],
        ["Zone 1 (Northeast)", "Zone 6 (Pacific Coast)", 42.00, 64.00, 122.50, 215.00, 355.00, "2-3 Days"],
        ["Zone 2 (Mid-Atlantic)", "Zone 6 (Pacific Coast)", 41.50, 62.00, 119.00, 208.00, 345.00, "2-3 Days"],
        ["Zone 4 (Midwest)", "Zone 6 (Pacific Coast)", 36.00, 52.50, 98.00, 172.00, 285.00, "2 Days"],
        ["JFK Airport", "LHR London Heathrow", 65.00, 110.00, 215.00, 390.00, 680.00, "1-2 Days"],
        ["ORD Chicago", "FRA Frankfurt", 68.00, 115.00, 225.00, 410.00, 715.00, "1-2 Days"],
        ["LAX Los Angeles", "NRT Tokyo Narita", 74.00, 128.00, 248.00, 450.00, 790.00, "2 Days"]
    ]

    for row_idx, row_values in enumerate(data, 10):
        for col_idx, val in enumerate(row_values, 1):
            cell = ws.cell(row=row_idx, column=col_idx, value=val)
            if col_idx in range(3, 8):
                cell.number_format = "$#,##0.00"
                cell.alignment = Alignment(horizontal="right")
            elif col_idx == 8:
                cell.alignment = Alignment(horizontal="center")

    wb.save(file_path)

def gen_dhl_csv(file_path: Path):
    lines = [
        "DHL Freight - European Road Freight Rate Card",
        "Carrier,DHL Freight",
        "Service Level,LTL Economy",
        "Currency,EUR",
        "Effective Date,2024-02-01",
        "Expiry Date,2024-12-31",
        "Fuel Surcharge,12.8%",
        "Handling Fee,15.00",
        "Minimum Charge,45.00",
        "",
        "Origin,Destination,Weight Min,Weight Max,Weight Unit,Base Rate,Currency,Transit Time,Min Charge",
        "Frankfurt (DE),Paris (FR),0,100,kg,85.50,EUR,24-48 hrs,45.00",
        "Frankfurt (DE),Milan (IT),0,100,kg,110.00,EUR,48 hrs,50.00",
        "Frankfurt (DE),Madrid (ES),0,100,kg,165.00,EUR,72 hrs,60.00",
        "Frankfurt (DE),Warsaw (PL),0,100,kg,95.00,EUR,48 hrs,45.00",
        "Frankfurt (DE),Amsterdam (NL),0,100,kg,62.00,EUR,24 hrs,40.00",
        "Frankfurt (DE),Vienna (AT),0,100,kg,78.00,EUR,24-48 hrs,45.00",
        "Rotterdam (NL),Antwerp (BE),0,100,kg,48.00,EUR,24 hrs,35.00",
        "Rotterdam (NL),Hamburg (DE),0,100,kg,72.00,EUR,24 hrs,45.00",
        "Hamburg (DE),Copenhagen (DK),0,100,kg,88.00,EUR,24-48 hrs,50.00",
        "Lyon (FR),Barcelona (ES),0,100,kg,92.00,EUR,24-48 hrs,45.00"
    ]
    with open(file_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

def gen_maersk_pdf(file_path: Path):
    doc = SimpleDocTemplate(str(file_path), pagesize=letter, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontSize=18,
        leading=22,
        textColor=colors.HexColor('#00243D'),  # Maersk Navy
        spaceAfter=10
    )
    subtitle_style = ParagraphStyle(
        'DocSub',
        parent=styles['Normal'],
        fontSize=10,
        textColor=colors.HexColor('#4A5568'),
        spaceAfter=15
    )
    meta_style = ParagraphStyle(
        'MetaStyle',
        parent=styles['Normal'],
        fontSize=9,
        leading=13,
        textColor=colors.HexColor('#1A202C')
    )
    
    elements = []
    elements.append(Paragraph("MAERSK LINE - OCEAN SPOT RATE SCHEDULE", title_style))
    elements.append(Paragraph("A.P. Moller - Maersk Global Container Shipping Rates", subtitle_style))
    
    # Metadata Box Table
    meta_data = [
        [Paragraph("<b>Carrier Name:</b> Maersk", meta_style), Paragraph("<b>Effective Date:</b> 2024-03-01", meta_style)],
        [Paragraph("<b>Service Mode:</b> FCL Ocean Freight", meta_style), Paragraph("<b>Expiry Date:</b> 2024-09-30", meta_style)],
        [Paragraph("<b>Currency:</b> USD", meta_style), Paragraph("<b>Fuel Surcharge (BAF):</b> 8.5%", meta_style)],
        [Paragraph("<b>Terminal Handling (THC):</b> $220.00", meta_style), Paragraph("<b>Minimum Charge:</b> $650.00", meta_style)]
    ]
    meta_table = Table(meta_data, colWidths=[260, 260])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#F7FAFC')),
        ('BOX', (0, 0), (-1, -1), 1, colors.HexColor('#CBD5E1')),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('PADDING', (0, 0), (-1, -1), 6),
    ]))
    elements.append(meta_table)
    elements.append(Spacer(1, 15))
    
    # Rates Table
    elements.append(Paragraph("<b>PORT-TO-PORT CONTAINER FREIGHT RATES (USD)</b>", styles['Heading3']))
    elements.append(Spacer(1, 5))
    
    rates_header = ["Port of Loading", "Port of Discharge", "Container Size", "Base Rate ($)", "Transit Time", "Min Charge"]
    rates_rows = [
        ["Shanghai, CN", "Los Angeles, US", "40ft High Cube", "2850.00", "14-16 Days", "650.00"],
        ["Ningbo, CN", "Long Beach, US", "40ft High Cube", "2900.00", "15-18 Days", "650.00"],
        ["Shenzhen, CN", "Rotterdam, NL", "40ft High Cube", "3450.00", "24-28 Days", "700.00"],
        ["Singapore, SG", "Hamburg, DE", "40ft High Cube", "3100.00", "22-26 Days", "700.00"],
        ["Busan, KR", "Seattle, US", "40ft Standard", "2600.00", "12-14 Days", "650.00"],
        ["Rotterdam, NL", "New York, US", "20ft Standard", "1850.00", "9-12 Days", "500.00"],
        ["Antwerp, BE", "Charleston, US", "40ft Standard", "2250.00", "11-14 Days", "550.00"],
        ["Yokohama, JP", "Vancouver, CA", "40ft High Cube", "2750.00", "11-13 Days", "650.00"],
        ["Mumbai, IN", "Felixstowe, UK", "20ft Standard", "1650.00", "18-21 Days", "500.00"],
        ["Santos, BR", "Savannah, US", "40ft Standard", "2400.00", "16-19 Days", "600.00"]
    ]
    
    table_data = [rates_header] + rates_rows
    rate_table = Table(table_data, colWidths=[100, 100, 85, 80, 80, 75])
    rate_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#00243D')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8.5),
        ('ALIGN', (3, 0), (-1, -1), 'CENTER'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
        ('PADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(rate_table)
    
    doc.build(elements)

def gen_ups_image(file_path: Path):
    # Create high-res rate card graphic
    img = Image.new("RGB", (900, 600), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    
    # Title & Header
    draw.rectangle([(0, 0), (900, 80)], fill=(53, 29, 17))  # UPS Brown
    draw.text((30, 25), "UPS Ground Freight - Regional Rate Schedule 2024", fill=(255, 181, 0))
    
    # Metadata
    draw.rectangle([(30, 100), (870, 170)], fill=(245, 245, 245), outline=(210, 210, 210))
    draw.text((45, 110), "Carrier: UPS", fill=(0, 0, 0))
    draw.text((45, 135), "Service: Ground", fill=(0, 0, 0))
    draw.text((260, 110), "Currency: USD", fill=(0, 0, 0))
    draw.text((260, 135), "Fuel Surcharge: 13.5%", fill=(0, 0, 0))
    draw.text((500, 110), "Effective Date: 2024-01-15", fill=(0, 0, 0))
    draw.text((500, 135), "Expiry Date: 2024-12-31", fill=(0, 0, 0))
    draw.text((720, 110), "Min Charge: $38.00", fill=(0, 0, 0))
    
    # Table header
    draw.rectangle([(30, 190), (870, 225)], fill=(53, 29, 17))
    headers = "Origin                 Destination             Weight Slab       Base Rate ($)    Transit"
    draw.text((45, 202), headers, fill=(255, 255, 255))
    
    # Rows
    rows = [
        ("Atlanta, GA", "Charlotte, NC", "0-25 kg", "34.50", "1-2 Days"),
        ("Atlanta, GA", "Miami, FL", "0-25 kg", "48.00", "2 Days"),
        ("Atlanta, GA", "Dallas, TX", "0-25 kg", "62.00", "2-3 Days"),
        ("Chicago, IL", "Detroit, MI", "0-25 kg", "32.00", "1 Day"),
        ("Chicago, IL", "Minneapolis, MN", "0-25 kg", "41.50", "1-2 Days"),
        ("Chicago, IL", "Denver, CO", "0-25 kg", "68.00", "2-3 Days"),
        ("Seattle, WA", "Portland, OR", "0-25 kg", "29.50", "1 Day"),
        ("Seattle, WA", "San Francisco, CA", "0-25 kg", "55.00", "2 Days"),
        ("Dallas, TX", "Houston, TX", "0-25 kg", "28.00", "1 Day"),
        ("Dallas, TX", "Phoenix, AZ", "0-25 kg", "58.50", "2 Days")
    ]
    
    y = 235
    for idx, (orig, dest, slab, rate, transit) in enumerate(rows):
        bg = (248, 250, 252) if idx % 2 == 1 else (255, 255, 255)
        draw.rectangle([(30, y - 2), (870, y + 25)], fill=bg, outline=(230, 230, 230))
        line_str = f"{orig:<22} {dest:<23} {slab:<17} {rate:<16} {transit}"
        draw.text((45, y + 4), line_str, fill=(20, 20, 20))
        y += 28

    img.save(file_path)

if __name__ == "__main__":
    from app.config import settings
    generate_all_samples(settings.SAMPLES_DIR)
