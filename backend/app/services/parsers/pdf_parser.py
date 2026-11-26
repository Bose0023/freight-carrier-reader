from pathlib import Path
from typing import Dict, Any, List
import pdfplumber
import pypdf

class PDFParser:
    @staticmethod
    def parse(file_path: str | Path) -> Dict[str, Any]:
        """
        Parses a PDF file to extract raw text, page layouts, and structured tables.
        Returns:
            {
                "raw_text": str,
                "pages": list[dict],
                "tables": list[list[list[str]]],
                "page_count": int,
                "metadata": dict
            }
        """
        file_path = Path(file_path)
        if not file_path.exists():
            raise FileNotFoundError(f"PDF file not found: {file_path}")

        extracted_text_pages = []
        all_tables = []
        page_details = []

        # 1. Use pdfplumber for high-fidelity text and table extraction
        try:
            with pdfplumber.open(file_path) as pdf:
                page_count = len(pdf.pages)
                for idx, page in enumerate(pdf.pages):
                    page_text = page.extract_text() or ""
                    extracted_text_pages.append(page_text)
                    
                    # Extract tables from page
                    page_tables = page.extract_tables() or []
                    cleaned_tables = []
                    for table in page_tables:
                        # Clean cells: convert None to "", strip whitespace
                        cleaned_table = [
                            [str(cell).strip() if cell is not None else "" for cell in row]
                            for row in table if any(cell for cell in row)
                        ]
                        if cleaned_table:
                            cleaned_tables.append(cleaned_table)
                            all_tables.append(cleaned_table)

                    page_details.append({
                        "page_number": idx + 1,
                        "text": page_text,
                        "table_count": len(cleaned_tables)
                    })
        except Exception as e:
            # Fallback to pypdf if pdfplumber encounters an error
            print(f"Warning: pdfplumber failed with {e}, falling back to pypdf...")
            try:
                reader = pypdf.PdfReader(str(file_path))
                page_count = len(reader.pages)
                for idx, page in enumerate(reader.pages):
                    page_text = page.extract_text() or ""
                    extracted_text_pages.append(page_text)
                    page_details.append({
                        "page_number": idx + 1,
                        "text": page_text,
                        "table_count": 0
                    })
            except Exception as pypdf_err:
                raise RuntimeError(f"Failed to parse PDF document: {pypdf_err}")

        full_text = "\n\n".join(extracted_text_pages)

        return {
            "raw_text": full_text,
            "pages": page_details,
            "tables": all_tables,
            "page_count": page_count,
            "file_name": file_path.name
        }
