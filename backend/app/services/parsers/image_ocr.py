import os
from pathlib import Path
from typing import Dict, Any
from PIL import Image, ImageEnhance, ImageFilter
import pytesseract

# Check common Windows paths for Tesseract OCR
WINDOWS_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    r"C:\Users\Asus\AppData\Local\Tesseract-OCR\tesseract.exe",
]

tesseract_available = False
for p in WINDOWS_TESSERACT_PATHS:
    if os.path.exists(p):
        pytesseract.pytesseract.tesseract_cmd = p
        tesseract_available = True
        break

if not tesseract_available:
    # Check if 'tesseract' is in standard PATH
    try:
        import shutil
        if shutil.which("tesseract"):
            tesseract_available = True
    except Exception:
        pass

class ImageOCRParser:
    @staticmethod
    def parse(file_path: str | Path) -> Dict[str, Any]:
        """
        Extracts text from images (PNG, JPG, JPEG) using PIL and Tesseract OCR.
        Preprocesses images (grayscale, contrast boost) for higher extraction accuracy.
        """
        file_path = Path(file_path)
        if not file_path.exists():
            raise FileNotFoundError(f"Image file not found: {file_path}")

        try:
            image = Image.open(file_path)
            # Basic preprocessing: convert to grayscale, increase contrast
            gray_image = image.convert("L")
            enhancer = ImageEnhance.Contrast(gray_image)
            enhanced_image = enhancer.enhance(1.8)
        except Exception as e:
            raise RuntimeError(f"Error opening image {file_path.name}: {e}")

        extracted_text = ""
        tables = []
        is_ocr_working = False

        if tesseract_available:
            try:
                # Run OCR with Page Segmentation Mode 6 (Assume a single uniform block of text)
                extracted_text = pytesseract.image_to_string(enhanced_image, config="--psm 6")
                is_ocr_working = True
            except Exception as ocr_err:
                print(f"Warning: Tesseract execution failed: {ocr_err}")
                extracted_text = f"[OCR Error: {ocr_err}]"
        else:
            extracted_text = (
                f"[Notice: Tesseract OCR is not installed or not in system PATH for {file_path.name}. "
                f"For full image OCR support on Windows, install Tesseract OCR or upload PDF/Excel/CSV files.]"
            )

        # Build table representation by splitting lines on tabs or multiple spaces
        if extracted_text:
            lines = [l.strip() for l in extracted_text.splitlines() if l.strip()]
            potential_table = []
            for line in lines:
                parts = [p.strip() for p in line.replace("\t", "   ").split("   ") if p.strip()]
                if len(parts) >= 2:
                    potential_table.append(parts)
            if potential_table:
                tables.append(potential_table)

        return {
            "raw_text": extracted_text,
            "tables": tables,
            "ocr_available": is_ocr_working,
            "file_name": file_path.name,
            "image_dimensions": f"{image.width}x{image.height}"
        }
