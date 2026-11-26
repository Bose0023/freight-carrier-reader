import csv
import io
import os
import tempfile
from pathlib import Path
from typing import Dict, Any, List, Union
import pandas as pd

class ExcelParser:
    @staticmethod
    def parse(file_path: Union[str, Path, bytes, io.BytesIO]) -> Dict[str, Any]:
        """
        Parses Excel (.xlsx, .xls) and CSV (.csv) files.
        Handles ragged headers, metadata rows, and multi-sheet workbooks.
        """
        temp_file = None
        if isinstance(file_path, (bytes, io.BytesIO)):
            raw_bytes = file_path if isinstance(file_path, bytes) else file_path.getvalue()
            temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx")
            temp_file.write(raw_bytes)
            temp_file.flush()
            temp_file.close()
            target_path = Path(temp_file.name)
        else:
            target_path = Path(file_path)

        if not target_path.exists():
            raise FileNotFoundError(f"File not found: {target_path}")

        try:
            suffix = target_path.suffix.lower()
            all_tables = []
            text_lines = []
            sheet_names = []

            if suffix == ".csv":
                sheet_names = ["Sheet1"]
                try:
                    # Try UTF-8 with fallback encodings
                    encodings = ["utf-8-sig", "utf-8", "latin-1"]
                    raw_text_content = None
                    for enc in encodings:
                        try:
                            with open(target_path, "r", encoding=enc) as f:
                                raw_text_content = f.read()
                                break
                        except UnicodeDecodeError:
                            continue

                    if raw_text_content is None:
                        raise RuntimeError("Unable to decode CSV file with supported encodings.")

                    # Detect delimiter dynamically (supports comma, semicolon, tab, pipe)
                    delimiters = [",", ";", "\t", "|"]
                    detected_delimiter = ","

                    # 1. Try csv.Sniffer
                    try:
                        sample = raw_text_content[:4096]
                        sniffed = csv.Sniffer().sniff(sample, delimiters=delimiters)
                        if sniffed.delimiter in delimiters:
                            detected_delimiter = sniffed.delimiter
                    except Exception:
                        pass

                    # 2. Fallback delimiter detection heuristic
                    lines = [l for l in raw_text_content.splitlines() if l.strip()][:30]
                    if lines:
                        best_score = -1
                        for d in delimiters:
                            col_counts = []
                            for line in lines:
                                try:
                                    row = next(csv.reader([line], delimiter=d))
                                    col_counts.append(len(row))
                                except Exception:
                                    col_counts.append(1)
                            multi_cols = [c for c in col_counts if c >= 2]
                            if multi_cols:
                                from collections import Counter
                                modal_count, freq = Counter(multi_cols).most_common(1)[0]
                                score = freq * modal_count
                                if score > best_score:
                                    best_score = score
                                    detected_delimiter = d

                    # Parse rows using detected delimiter
                    reader = csv.reader(io.StringIO(raw_text_content), delimiter=detected_delimiter)
                    rows = [[cell.strip() for cell in row] for row in reader]

                    # Filter empty rows
                    cleaned_table = [r for r in rows if any(cell for cell in r)]
                    if cleaned_table:
                        all_tables.append(cleaned_table)
                        for r in cleaned_table:
                            text_lines.append(" | ".join([c for c in r if c]))
                except Exception as e:
                    raise RuntimeError(f"Error reading CSV {target_path.name}: {e}")

            elif suffix in [".xlsx", ".xls"]:
                try:
                    if suffix == ".xlsx":
                        import openpyxl
                        wb = openpyxl.load_workbook(target_path, data_only=True)
                        sheet_names = wb.sheetnames

                        for sheet in sheet_names:
                            ws = wb[sheet]
                            # Handle merged cells: safely unmerge and forward-fill top-left value across all cells in range
                            try:
                                merged_ranges = list(ws.merged_cells.ranges)
                                for mr in merged_ranges:
                                    try:
                                        top_val = ws.cell(row=mr.min_row, column=mr.min_col).value
                                        ws.unmerge_cells(range_string=str(mr))
                                        for r in range(mr.min_row, mr.max_row + 1):
                                            for c in range(mr.min_col, mr.max_col + 1):
                                                ws.cell(row=r, column=c).value = top_val
                                    except Exception:
                                        pass
                            except Exception:
                                pass

                            cleaned_table = []
                            for row in ws.iter_rows(values_only=True):
                                cleaned_row = [str(c).strip() if c is not None else "" for c in row]
                                if any(cleaned_row):
                                    cleaned_table.append(cleaned_row)

                            if cleaned_table:
                                all_tables.append(cleaned_table)
                                text_lines.append(f"--- Sheet: {sheet} ---")
                                for row in cleaned_table:
                                    text_lines.append(" | ".join([c for c in row if c]))
                    else:
                        # Fallback or .xls legacy format
                        excel_file = pd.ExcelFile(target_path)
                        sheet_names = excel_file.sheet_names

                        for sheet in sheet_names:
                            df = pd.read_excel(excel_file, sheet_name=sheet, header=None, dtype=str)
                            df = df.fillna("")
                            table_grid = df.values.tolist()
                            cleaned_table = [
                                [str(cell).strip() for cell in row]
                                for row in table_grid if any(str(cell).strip() for cell in row)
                            ]
                            if cleaned_table:
                                all_tables.append(cleaned_table)
                                text_lines.append(f"--- Sheet: {sheet} ---")
                                for row in cleaned_table:
                                    text_lines.append(" | ".join([c for c in row if c]))
                except Exception as e:
                    # If openpyxl failed, try pandas as fallback
                    try:
                        excel_file = pd.ExcelFile(target_path)
                        sheet_names = excel_file.sheet_names
                        all_tables.clear()
                        text_lines.clear()

                        for sheet in sheet_names:
                            df = pd.read_excel(excel_file, sheet_name=sheet, header=None, dtype=str)
                            df = df.fillna("")
                            table_grid = df.values.tolist()
                            cleaned_table = [
                                [str(cell).strip() for cell in row]
                                for row in table_grid if any(str(cell).strip() for cell in row)
                            ]
                            if cleaned_table:
                                all_tables.append(cleaned_table)
                                text_lines.append(f"--- Sheet: {sheet} ---")
                                for row in cleaned_table:
                                    text_lines.append(" | ".join([c for c in row if c]))
                    except Exception as fallback_err:
                        raise RuntimeError(f"Error reading Excel {target_path.name}: {fallback_err}")
            else:
                raise ValueError(f"Unsupported spreadsheet format: {suffix}")

            raw_text = "\n".join(text_lines)

            return {
                "raw_text": raw_text,
                "tables": all_tables,
                "sheets": sheet_names,
                "file_name": target_path.name
            }
        finally:
            if temp_file is not None:
                try:
                    os.unlink(temp_file.name)
                except Exception:
                    pass
