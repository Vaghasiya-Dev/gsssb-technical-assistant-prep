import json
import re
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SYLLABUS_PATH = ROOT / "reference" / "syllabus.md"
ROADMAP_PATH = ROOT / "reference" / "roadmap.md"
OUTPUT_PATH = ROOT / "prisma" / "reference-data.json"
MONTHS = {
    "Jan": 1,
    "Feb": 2,
    "Mar": 3,
    "Apr": 4,
    "May": 5,
    "Jun": 6,
    "Jul": 7,
    "Aug": 8,
    "Sep": 9,
    "Oct": 10,
    "Nov": 11,
    "Dec": 12,
}


def slug(value: str) -> str:
    value = value.lower().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value


def parse_syllabus() -> dict:
    parts = []
    current_part = None
    current_topic = None
    current_subtopic = None
    source = SYLLABUS_PATH.read_text(encoding="utf-8").splitlines()

    for line in source:
        part_match = re.match(r"^# PART ([AB])\b", line)
        if part_match:
            letter = part_match.group(1)
            current_part = {
                "id": f"part-{letter.lower()}",
                "title": f"Part {letter}",
                "code": f"PART_{letter}",
                "type": "PART",
                "order": 1 if letter == "A" else 2,
                "children": [],
            }
            parts.append(current_part)
            current_topic = None
            current_subtopic = None
            continue

        topic_match = re.match(r"^## (\d+)\. (.+)$", line)
        if topic_match and current_part:
            order = int(topic_match.group(1))
            title = topic_match.group(2).strip()
            topic_id = f"{current_part['id']}-topic-{order}-{slug(title)}"
            current_topic = {
                "id": topic_id,
                "title": title,
                "type": "TOPIC",
                "order": order,
                "children": [],
            }
            current_part["children"].append(current_topic)
            current_subtopic = None
            continue

        subtopic_match = re.match(r"^(\d+)\. (.+)$", line)
        if subtopic_match and current_topic:
            order = int(subtopic_match.group(1))
            title = subtopic_match.group(2).strip()
            current_subtopic = {
                "id": f"{current_topic['id']}-subtopic-{order}",
                "title": title,
                "type": "SUBTOPIC",
                "order": order,
                "children": [],
            }
            current_topic["children"].append(current_subtopic)
            continue

        detail_match = re.match(r"^\s+- (.+)$", line)
        if detail_match and current_subtopic:
            order = len(current_subtopic["children"]) + 1
            current_subtopic["children"].append(
                {
                    "id": f"{current_subtopic['id']}-detail-{order}",
                    "title": detail_match.group(1).strip(),
                    "type": "DETAIL",
                    "order": order,
                    "children": [],
                }
            )

    return {"parts": parts}


def parse_roadmap() -> list:
    days = []
    year = 2026
    previous_month = 12
    week_number = None

    for line in ROADMAP_PATH.read_text(encoding="utf-8").splitlines():
        week_match = re.match(r"^### Week (\d+) — ", line)
        if week_match:
            week_number = int(week_match.group(1))
            continue

        day_match = re.match(r"^- \*\*(\d{1,2}) ([A-Z][a-z]{2}):\*\* (.+)$", line)
        if not day_match:
            continue
        if week_number is None:
            raise ValueError("A roadmap day was found before a week heading.")

        day_number = int(day_match.group(1))
        month_name = day_match.group(2)
        month = MONTHS[month_name]
        if month < previous_month:
            year += 1
        previous_month = month
        scheduled_date = date(year, month, day_number)
        study_day = (scheduled_date - date(2026, 12, 24)).days + 1
        is_final_light_day = scheduled_date == date(2027, 3, 31)
        is_weekly_light_day = study_day % 7 == 0
        planned_minutes = (
            120 if is_final_light_day else (180 if is_weekly_light_day else 240)
        )
        days.append(
            {
                "date": scheduled_date.isoformat(),
                "weekNumber": week_number,
                "title": f"Week {week_number} · {scheduled_date.strftime('%d %b')}",
                "objective": day_match.group(3).strip(),
                "plannedMinutes": planned_minutes,
            }
        )

    expected_dates = {
        date.fromordinal(date(2026, 12, 24).toordinal() + index).isoformat()
        for index in range(98)
    }
    actual_dates = [day["date"] for day in days]
    if len(days) != 98 or len(set(actual_dates)) != 98 or set(actual_dates) != expected_dates:
        raise ValueError(
            f"Expected 98 unique roadmap dates from 2026-12-24 to 2027-03-31; found {len(days)}."
        )

    return days


def count_nodes(nodes: list) -> dict:
    counts = {"topics": 0, "subtopics": 0, "details": 0}
    for node in nodes:
        if node.get("type") == "TOPIC":
            counts["topics"] += 1
        elif node.get("type") == "SUBTOPIC":
            counts["subtopics"] += 1
        elif node.get("type") == "DETAIL":
            counts["details"] += 1
        child_counts = count_nodes(node["children"])
        for key, value in child_counts.items():
            counts[key] += value
    return counts


def main() -> None:
    syllabus = parse_syllabus()
    roadmap = parse_roadmap()
    topic_counts = count_nodes(syllabus["parts"])
    data = {
        "metadata": {
            "advertisement": "456/2026-27",
            "examQuestions": 210,
            "examMarks": 210,
            "studyStartDate": "2026-12-24",
            "studyEndDate": "2027-03-31",
            "expectedDays": 98,
            "counts": topic_counts,
        },
        "syllabus": syllabus,
        "roadmap": roadmap,
    }
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Imported {topic_counts['topics']} main topics, "
        f"{topic_counts['subtopics']} subtopics, "
        f"{topic_counts['details']} detail nodes, and {len(roadmap)} roadmap days."
    )


if __name__ == "__main__":
    main()
