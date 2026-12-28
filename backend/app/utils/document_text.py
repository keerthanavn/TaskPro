"""Validate an uploaded document and turn it into plain text."""

import io
import os
import unicodedata
import zipfile
from functools import lru_cache

import docx
import pymupdf
from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_PDF_PAGES = 30
MAX_IMAGE_PIXELS = 25_000_000
MAX_DOCX_UNCOMPRESSED = 50 * 1024 * 1024

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".png", ".jpg", ".jpeg"}


def _reject(detail: str, status_code: int = 400):
    raise HTTPException(status_code=status_code, detail=detail)


@lru_cache(maxsize=1)
def _ocr_engine():
    # Loaded on first use because the OCR models take a few seconds
    from rapidocr_onnxruntime import RapidOCR

    return RapidOCR()


def _ocr(image_bytes: bytes) -> str:
    result, _ = _ocr_engine()(image_bytes)
    return "\n".join(line[1] for line in result or [])


def _from_image(data: bytes) -> str:
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format not in ("PNG", "JPEG"):
                _reject("The file is not a valid PNG or JPEG image")

            if image.width * image.height > MAX_IMAGE_PIXELS:
                _reject("The image is too large. Use one under 25 megapixels")
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError):
        _reject("The image is damaged or not supported")

    return _ocr(data)


def _from_pdf(data: bytes) -> str:
    if not data.startswith(b"%PDF"):
        _reject("The file is not a valid PDF")

    with pymupdf.open(stream=data, filetype="pdf") as document:
        if document.needs_pass:
            _reject("Password-protected PDFs are not supported")

        if document.page_count > MAX_PDF_PAGES:
            _reject(f"PDF cannot have more than {MAX_PDF_PAGES} pages")

        pages = []

        for page in document:
            text = page.get_text().strip()

            # Scanned pages carry an image but no text layer
            if not text and page.get_images():
                text = _ocr(page.get_pixmap(dpi=150).tobytes("png"))

            pages.append(text)

    return "\n\n".join(pages)


def _from_docx(data: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if "word/document.xml" not in archive.namelist():
            _reject("The file is not a valid Word document")

        if sum(item.file_size for item in archive.infolist()) > MAX_DOCX_UNCOMPRESSED:
            _reject("The Word document is too large")

    document = docx.Document(io.BytesIO(data))
    lines = []

    # Keep paragraphs and tables in the order they appear
    for block in document.iter_inner_content():
        if isinstance(block, docx.table.Table):
            for row in block.rows:
                lines.append(" | ".join(cell.text.strip() for cell in row.cells))
        else:
            lines.append(block.text)

    return "\n".join(lines)


def _from_text(data: bytes) -> str:
    encoding = "utf-16" if data.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"

    try:
        text = data.decode(encoding)
    except UnicodeDecodeError:
        _reject("The text file must be UTF-8 or UTF-16 encoded")

    if "\x00" in text:
        _reject("The file is not a plain text file")

    return text


def extract_text(file: UploadFile) -> str:
    extension = os.path.splitext(file.filename or "")[1].lower()

    if extension not in ALLOWED_EXTENSIONS:
        _reject("Upload a PDF, DOCX, TXT, PNG or JPG file")

    data = file.file.read(MAX_FILE_SIZE + 1)

    if not data:
        _reject("The file is empty")

    if len(data) > MAX_FILE_SIZE:
        _reject("File size cannot exceed 10 MB")

    readers = {
        ".pdf": _from_pdf,
        ".docx": _from_docx,
        ".txt": _from_text,
    }

    try:
        text = readers.get(extension, _from_image)(data).strip()
    except HTTPException:
        raise
    except Exception:
        _reject("The file could not be read. It may be damaged")

    if not text:
        _reject("No readable text was found in this file", 422)

    # PDFs often store "fi" and similar as single characters
    return unicodedata.normalize("NFKC", text)
