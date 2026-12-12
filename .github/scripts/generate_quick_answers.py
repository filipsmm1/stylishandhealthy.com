from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "assets" / "js" / "answers-data.js"
MIN_COUNT = 1000

GENERIC_HEADINGS = {
    "about the author",
    "affiliate disclosure",
    "article summary",
    "at a glance",
    "build the cluster",
    "continue reading",
    "disclosure",
    "editor s note",
    "how we chose",
    "how we researched this",
    "how we reviewed the evidence",
    "in short",
    "keep reading",
    "key takeaways",
    "medical disclaimer",
    "methodology",
    "more guides",
    "next steps",
    "our buying verdict",
    "our method",
    "our picks",
    "our verdict",
    "quick answer",
    "quick summary",
    "read next",
    "related articles",
    "related guides",
    "research notes",
    "summary",
    "the bottom line",
    "the short answer",
    "the verdict",
    "tl dr",
    "verdict",
    "why it matters",
    "why this matters",
    "morning",
    "evening",
    "night",
    "am",
    "pm",
    "routine",
    "the routine",
    "stylish healthy rating",
    "our rating",
    "rating",
    "pros",
    "cons",
    "pros and cons",
    "price",
    "ingredients",
    "full ingredient list",
    "the takeaway",
    "takeaway",
    "final verdict",
    "who we are",
    "what we found",
    "quick questions",
    "bottom line",
    "conclusion",
    "faq",
    "faqs",
    "final thoughts",
    "references",
    "related reading",
    "sources",
    "table of contents",
}

DISPLAY_OVERRIDES = {
    (
        "salicylic-acid-2",
        "What does salicylic acid 2% do for skin?",
    ): {
        "question": "Can salicylic acid treat acne?",
        "answer": (
            "Yes. Salicylic acid can help mild clogged-pore acne, especially blackheads "
            "and whiteheads, because it loosens dead skin cells inside pores."
        ),
    },
    (
        "can-hair-products-cause-forehead-acne",
        "What should I know about repeated exposure can support comedone formation?",
    ): {
        "question": "What causes closed comedones?",
    },
    (
        "do-led-face-masks-work",
        "What Does the Research Actually Show?",
    ): {
        "question": "Do LED face masks work?",
        "answer": (
            "They can, but results are usually modest. Red and near-infrared light may "
            "slightly improve fine lines, texture, redness, and firmness with consistent use."
        ),
    },
}


def clean(value: str) -> str:
    value = re.sub(r"<sup\b.*?</sup>", "", value or "", flags=re.IGNORECASE | re.DOTALL)
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"\s+", " ", html.unescape(value)).strip()
    value = re.sub(r"\s*\[\d+(?:[,–-]\d+)*\]", "", value)
    value = re.sub(r"(?<=[.!?])(?:\s+\d{1,2})+(?=\s+[A-Z]|$)", "", value)
    value = re.sub(r"\s*\u2014\s*", ", ", value)
    return re.sub(r"\s+([.,;:])", r"\1", value).replace("\u2011", "-").replace(",,", ",")


def walk_json(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_json(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_json(child)


def article_title(raw: str, fallback: str) -> str:
    match = re.search(r"<title>(.*?)</title>", raw, re.IGNORECASE | re.DOTALL)
    title = clean(match.group(1)) if match else fallback.replace("-", " ").title()
    title = re.split(r"\s+[|–—-]\s+Stylishandhealthy", title, maxsplit=1, flags=re.IGNORECASE)[0]
    return title


def short_answer(value: str) -> str:
    text = clean(value)
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", text)
    answer = sentences[0] if sentences else text
    if len(answer) < 65 and len(sentences) > 1:
        answer = f"{answer} {sentences[1]}"
    if len(answer) > 260:
        clipped = answer[:250].rsplit(" ", 1)[0].rstrip(" ,;:")
        answer = f"{clipped}."
    return answer


SKIP_PARAGRAPH = re.compile(
    r"^(note|sources?|medical note|disclosure|affiliate|last updated|updated|photo|image|"
    r"editor'?s note|disclaimer|read more|see also|related|prices?)\b[:.]?",
    re.IGNORECASE,
)
IMPERATIVE = {
    "add", "alternate", "apply", "ask", "avoid", "build", "change", "check", "choose", "cleanse",
    "consider", "cut", "drink", "eat", "give", "go", "keep", "layer", "limit", "look", "moisturize",
    "patch", "pick", "protect", "reapply", "reduce", "remove", "replace", "rinse", "see", "skip",
    "start", "stop", "swap", "switch", "take", "talk", "test", "track", "treat", "try", "use",
    "wash", "watch", "wear", "wait",
}
PLURAL_LEADS = {
    "benefits", "causes", "common", "downsides", "early", "ingredients", "key", "main", "mistakes",
    "myths", "other", "possible", "reasons", "red", "risks", "side", "signs", "symptoms", "tips",
    "types", "ways", "warning",
}
SMALL_WORDS = {"a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "vs", "with"}


def proper_words(raw: str) -> set[str]:
    """Words the article always capitalizes mid-sentence (brands, names)."""
    body = " ".join(clean(p) for p in re.findall(r"<(?:p|li|td)\b[^>]*>(.*?)</(?:p|li|td)>", raw, re.IGNORECASE | re.DOTALL))
    lower = set(re.findall(r"\b[a-z][a-z'-]+\b", body))
    caps = set(re.findall(r"(?<=[a-z0-9,;] )[A-Z][a-zA-Z'-]+", body))
    return {word for word in caps if word.lower() not in lower}


def sentence_case(text: str, keep: set[str]) -> str:
    words = text.split(" ")
    long_words = [w for w in words if len(w) > 3 and w[:1].isalpha()]
    if not long_words or sum(w[:1].isupper() for w in long_words) / len(long_words) < .6:
        return text
    cores = [w.strip("()\"'“”‘’,:;?!.") for w in words[1:]]
    if any(core in keep or re.search(r"[a-z][A-Z]", core) for core in cores):
        return text  # names a product or brand: title case is correct
    out = [words[0]]
    for word, core in zip(words[1:], cores):
        if core and ((core.isupper() and len(core) > 1) or re.search(r"[A-Z].*[A-Z]|\d", core)):
            out.append(word)
        else:
            out.append(word[:1].lower() + word[1:])
    return " ".join(out)


def lower_first(text: str, keep: set[str]) -> str:
    first = text.split(" ", 1)[0].strip("()\"'“”,:;")
    if first in keep or (first.isupper() and len(first) > 1) or re.search(r"[A-Z].*[A-Z]|\d", first):
        return text
    return text[:1].lower() + text[1:]


def question_from_heading(value: str, keep: set[str] | None = None) -> str:
    keep = keep or set()
    heading = clean(value)
    heading = re.sub(r"^(step\s+)?\d+[.):]?\s*", "", heading, flags=re.IGNORECASE).strip(" .:–—-")
    heading = re.sub(r"\s*\[\d+\]$", "", heading)
    if not heading or len(heading) < 4:
        return ""
    heading = sentence_case(heading, keep)
    if heading.endswith("?"):
        return heading
    claim = re.match(r"^(?:myth|claim|mistake)\s*#?\d*\s*[:.–-]\s*(.+)$", heading, re.IGNORECASE)
    if claim:
        return f"Is it true that {lower_first(claim.group(1).rstrip('.'), keep)}?"
    means = re.match(r"^what\s+(.+?)\s+(means|does)$", heading, re.IGNORECASE)
    if means:
        verb = "mean" if means.group(2).lower() == "means" else "do"
        return f"What does {means.group(1)} {verb}?"
    works = re.match(r"^(?:the\s+)?(?:science|research|evidence)\s+(?:behind|on)\s+(.+)$", heading, re.IGNORECASE) or \
        re.match(r"^how\s+(.+?)\s+works?$", heading, re.IGNORECASE)
    if works:
        return f"How does {works.group(1)} work?"
    if re.match(r"^if\s+", heading, re.IGNORECASE):
        return f"What {lower_first(heading, keep)}?"
    if re.match(r"^(you|your)\b.*\b(are|is|may|have|has|can|use|need|want|get|keep|feel|notice|see)\b", heading, re.IGNORECASE):
        return f"What if {lower_first(heading, keep)}?"
    vs = re.match(r"^(.+?)\s+(?:vs\.?|versus)\s+(.+)$", heading, re.IGNORECASE)
    if vs and ":" not in heading:
        left, right = vs.groups()
        return f"What is the difference between {lower_first(left, keep)} and {lower_first(right, keep)}?"
    how_to = re.match(r"^how to\s+(.+)$", heading, re.IGNORECASE)
    if how_to:
        return f"How do you {how_to.group(1)}?"
    what_reorder = re.match(r"^What\s+(.+?)\s+(is|are)$", heading, re.IGNORECASE)
    if what_reorder:
        subject, verb = what_reorder.groups()
        return f"What {verb.casefold()} {subject}?"
    if re.match(
        r"^(can|could|do|does|how|is|are|should|what|when|where|which|who|why|will|would)\b",
        heading,
        re.IGNORECASE,
    ):
        return f"{heading}?"
    first = heading.split(" ", 1)[0].casefold().strip(",:")
    if first in IMPERATIVE:
        return f"Should I {lower_first(heading, keep)}?"
    if first == "when":
        return f"{heading}?"
    if first == "for" and len(heading.split()) > 1:
        return f"What should I use {lower_first(heading, keep)}?"
    if first in PLURAL_LEADS:
        return f"What are {lower_first(heading, keep)}?"
    why_reorder = re.match(r"^(.+?)\s+(is|are)\s+(.+)$", heading, re.IGNORECASE)
    if why_reorder and len(why_reorder.group(1).split()) <= 5 and \
            why_reorder.group(1).split()[0].casefold() not in {"it", "this", "that", "these", "they", "there"}:
        subject, verb, detail = why_reorder.groups()
        return f"Why {verb.casefold()} {lower_first(subject, keep)} {detail}?"
    return f"What should I know about {lower_first(heading, keep)}?"


def first_good_paragraph(segment: str) -> str:
    for match in re.finditer(r"<p\b[^>]*>(.*?)</p>", segment, re.IGNORECASE | re.DOTALL):
        text = clean(match.group(1))
        if len(text) >= 80 and not SKIP_PARAGRAPH.match(text):
            return text
    items = [clean(item) for item in re.findall(r"<li\b[^>]*>(.*?)</li>", segment, re.IGNORECASE | re.DOTALL)]
    items = [item.rstrip(".") for item in items if 12 <= len(item) <= 200]
    if len(items) >= 2:
        joined = "; ".join(items[:3]) + "."
        return joined[0].upper() + joined[1:]
    return ""


def article_body(raw: str) -> str:
    start = re.search(r"<h1\b", raw, re.IGNORECASE)
    end = re.search(r"<footer\b", raw, re.IGNORECASE)
    body = raw[start.start() if start else 0:end.start() if end else len(raw)]
    body = re.sub(r"<(script|style|nav|aside|figure)\b.*?</\1>", " ", body, flags=re.IGNORECASE | re.DOTALL)
    return body


def extract_sections(raw: str) -> list[dict[str, str]]:
    sections: list[dict[str, str]] = []
    keep = proper_words(raw)
    body = article_body(raw)
    headings = list(re.finditer(r"<h([234])\b[^>]*>(.*?)</h\1>", body, re.IGNORECASE | re.DOTALL))
    for index, match in enumerate(headings):
        heading = clean(match.group(2))
        end = headings[index + 1].start() if index + 1 < len(headings) else len(body)
        segment = body[match.end():end]
        heading_key = re.sub(r"[^a-z0-9]+", " ", heading.casefold()).strip()
        heading_key = re.sub(r"^\d+\s+", "", heading_key)
        if (
            not heading
            or heading_key in GENERIC_HEADINGS
            or heading_key.startswith(("table of contents", "our ", "related ", "more from", "shop ", "where to buy", "sources"))
            or heading_key in {"in this guide", "what you will learn"}
            or heading_key.endswith((" faq", " faqs", " if you", " if", " when", " compared", " at a glance"))
            or heading_key.startswith(("stylish healthy", "best "))
            or "frequently asked" in heading_key
            or "cookie" in heading_key
            or "newsletter" in heading_key
        ):
            continue
        paragraph = first_good_paragraph(segment)
        if not paragraph:
            continue
        best_for = re.match(r"^best for\s*:\s*(.+)$", paragraph, re.IGNORECASE)
        if best_for and len(heading.split()) <= 9:
            question = f"Who is {heading} best for?"
            paragraph = best_for.group(1)
            paragraph = paragraph[0].upper() + paragraph[1:]
        else:
            question = question_from_heading(heading, keep)
            plain = re.sub(r"^(the|a|an)\s+", "", heading.strip(" ?.:"), flags=re.IGNORECASE)
            define = re.match(rf"^(?:the\s+|a\s+|an\s+)?{re.escape(plain)}\s+(is|are)\b", paragraph, re.IGNORECASE)
            if define and question.startswith("What should I know about") and len(plain.split()) <= 6:
                subject = paragraph[:define.end(1) - len(define.group(1))].strip()
                question = f"What {define.group(1).lower()} {lower_first(subject, keep)}?"
        if not question or len(question) > 140:
            continue
        if any(item["question"].casefold() == question.casefold() for item in sections):
            continue
        sections.append({"question": question, "answer": paragraph, "sourceKind": "section"})
    return sections


def extract_details(raw: str) -> list[dict[str, str]]:
    found = []
    for summary, body in re.findall(
        r"<details\b[^>]*>\s*<summary\b[^>]*>(.*?)</summary>(.*?)</details>", raw, re.IGNORECASE | re.DOTALL
    ):
        question = clean(summary)
        answer = first_good_paragraph(body) or clean(body)
        if question.endswith("?") and len(answer) >= 40:
            found.append({"question": question, "answer": answer, "sourceKind": "faq"})
    return found


def topic_for(slug: str) -> str:
    if any(token in slug for token in ("sunscreen", "spf", "uv-index", "relief-sun")):
        return "Sun care"
    if any(token in slug for token in ("fibermaxxing", "fitness")):
        return "Wellness"
    if any(token in slug for token in ("hair", "cyperus")):
        return "Hair & body"
    if any(token in slug for token in ("acne", "salicylic", "benzoyl", "pih", "pie")):
        return "Acne"
    if any(token in slug for token in ("review", "joseon", "garnier", "eqqual", "biodance", "medicube")):
        return "Product reviews"
    return "Skin care"


def extract_article(path: Path) -> dict:
    raw = path.read_text(encoding="utf-8")
    slug = path.stem
    questions: list[dict[str, str]] = []

    blocks = re.findall(
        r'<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        raw,
        re.IGNORECASE | re.DOTALL,
    )
    for block in blocks:
        try:
            value = json.loads(block.strip())
        except json.JSONDecodeError:
            continue
        for node in walk_json(value):
            if node.get("@type") != "Question":
                continue
            accepted = node.get("acceptedAnswer")
            if not isinstance(accepted, dict):
                continue
            question = clean(str(node.get("name", "")))
            answer = clean(str(accepted.get("text", "")))
            if not question or not answer or any(item["question"] == question for item in questions):
                continue
            questions.append({"question": question, "answer": answer, "sourceKind": "faq"})

    for item in extract_details(raw):
        if not any(existing["question"].casefold() == item["question"].casefold() for existing in questions):
            questions.append(item)

    faq_questions = {item["question"].casefold() for item in questions}
    questions.extend(
        section for section in extract_sections(raw)
        if section["question"].casefold() not in faq_questions
    )

    return {
        "slug": slug,
        "article": article_title(raw, slug),
        "topic": topic_for(slug),
        "questions": questions,
    }


def build_entries() -> list[dict[str, str]]:
    articles = [
        article
        for article in (extract_article(path) for path in sorted((ROOT / "blog").glob("*.html")))
        if article["questions"]
    ]

    selected: list[tuple[dict, dict]] = []
    selected_questions: set[str] = set()
    depth = max(len(article["questions"]) for article in articles)
    for question_index in range(depth):
        for article in articles:
            if question_index >= len(article["questions"]):
                continue
            candidate = article["questions"][question_index]
            override = DISPLAY_OVERRIDES.get((article["slug"], candidate["question"]), {})
            candidate_key = override.get("question", candidate["question"]).casefold()
            if candidate_key in selected_questions:
                continue
            selected.append((article, candidate))
            selected_questions.add(candidate_key)

    if len(selected) < MIN_COUNT:
        raise RuntimeError(f"Expected at least {MIN_COUNT} grounded answers, found {len(selected)}")

    entries: list[dict[str, str]] = []
    seen_questions: set[str] = set()
    for index, (article, source) in enumerate(selected, start=1):
        override = DISPLAY_OVERRIDES.get((article["slug"], source["question"]), {})
        question = override.get("question", source["question"])
        answer = override.get("answer", short_answer(source["answer"]))
        if question.casefold() in seen_questions:
            continue
        seen_questions.add(question.casefold())
        entries.append(
            {
                "id": f"qa-{index:04d}",
                "question": question,
                "answer": answer,
                "topic": article["topic"],
                "article": article["article"],
                "url": f"/blog/{article['slug']}",
                "sourceKind": source.get("sourceKind", "faq"),
            }
        )
        if source["question"] != question:
            entries[-1]["sourceQuestion"] = source["question"]
    return entries


def render(entries: list[dict[str, str]]) -> str:
    payload = json.dumps(entries, ensure_ascii=False, separators=(",", ":")).replace('},{"id"', '},\n{"id"')
    return (
        "/* Generated from FAQ answers and article sections already published in blog/*.html.\n"
        "   Run .github/scripts/generate_quick_answers.py after changing articles. */\n"
        f"window.SH_QUICK_ANSWERS = Object.freeze({payload});\n"
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="Fail if answers-data.js is stale")
    args = parser.parse_args()

    entries = build_entries()
    expected = render(entries)
    source_articles = len({entry["url"] for entry in entries})

    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != expected:
            print("Quick-answer data is stale. Run generate_quick_answers.py.")
            return 1
        print(f"Quick-answer data passed: {len(entries)} answers from {source_articles} articles")
        return 0

    OUTPUT.write_text(expected, encoding="utf-8")
    print(f"Generated {OUTPUT.relative_to(ROOT)} with {len(entries)} answers from {source_articles} articles")
    return 0


if __name__ == "__main__":
    sys.exit(main())
