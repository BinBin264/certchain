import re
import unicodedata
from typing import Iterable


def collapse_spaces(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", " ", value).strip()


def strip_label(value: str, labels: Iterable[str]) -> str:
    result = value
    for label in labels:
        result = re.sub(rf"^\s*{re.escape(label)}\s*[:\-–]?\s*", "", result, flags=re.IGNORECASE)
    return collapse_spaces(result)


def normalize_unicode(value: str | None) -> str:
    if not value:
        return ""
    return unicodedata.normalize("NFKC", value)


def title_case_name(value: str | None) -> str:
    text = collapse_spaces(normalize_unicode(value))
    if not text:
        return ""
    # Keep existing all-caps acronyms short, title-case normal words.
    words = []
    for word in text.split(" "):
        if len(word) <= 3 and word.isupper():
            words.append(word)
        else:
            words.append(word[:1].upper() + word[1:].lower())
    return " ".join(words)


def normalize_for_canonical(value: str | None) -> str:
    return collapse_spaces(normalize_unicode(value)).lower()
