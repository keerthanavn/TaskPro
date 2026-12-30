"""Checks that a file really is what its name says."""

ZIP = b"PK\x03\x04"
OLD_OFFICE = b"\xd0\xcf\x11\xe0"

STARTS = {
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".docx": (ZIP,),
    ".xlsx": (ZIP,),
    ".pptx": (ZIP,),
    ".doc": (OLD_OFFICE,),
    ".xls": (OLD_OFFICE,),
    ".ppt": (OLD_OFFICE,),
}


def content_matches(extension, head):
    """head is the first part of the file."""
    if extension == ".pdf":
        return b"%PDF" in head[:1024]

    if extension in (".txt", ".csv"):
        # Text has no zero bytes, except UTF-16 which starts with a marker
        return head[:2] in (b"\xff\xfe", b"\xfe\xff") or b"\x00" not in head

    return head.startswith(STARTS.get(extension, ()))


def image_type(data):
    """The real type of a picture, or None for anything else (including SVG)."""
    if data.startswith(STARTS[".jpg"]):
        return "image/jpeg"

    if data.startswith(STARTS[".png"]):
        return "image/png"

    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"

    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"

    return None
